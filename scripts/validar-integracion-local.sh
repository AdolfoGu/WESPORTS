#!/usr/bin/env bash
# Laboratorio local equivalente al job compose. No usar datos ni secretos reales.
set -euo pipefail
umask 077
root="$(git rev-parse --show-toplevel)"
cd "$root"
git diff --quiet HEAD -- || { echo 'Hay cambios versionados sin confirmar.' >&2; exit 1; }
commit="$(git rev-parse HEAD)"
node -e "if(process.versions.node.split('.')[0]!=='22')throw Error('Se requiere Node.js 22')"
npm --version
python3 -c 'import sys; assert sys.version_info >= (3,9), "Se requiere Python 3.9+"'
# Impide que MSYS reescriba rutas de contenedor al llamar Docker desde Bash.
docker(){ MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*' command docker "$@"; }
export -f docker
docker compose version
[[ "$(docker info --format '{{.OSType}}')" == linux ]] || { echo 'Docker debe usar contenedores Linux.' >&2; exit 1; }
lock="${TMPDIR:-/tmp}/wesports-integracion-local.lock"
mkdir "$lock" || { echo 'Ya hay un laboratorio local en curso o un lock pendiente de revisar.' >&2; exit 1; }
tmp=''
owned=0
run="$(date +%Y%m%d-%H%M%S)-$$"
out="$root/ui-screenshots/rc7-$run"
cleanup(){
 local status=$?
 trap - EXIT
 set +e
 if [[ "$owned" == 1 ]]; then
  cd "$tmp/source"
  if [[ -d ui-screenshots ]]; then
   mkdir -p "$out"
   cp -a ui-screenshots/. "$out/"
   echo "Artefactos sintéticos: $out"
  fi
  for p in wesports-restore-ci wesports-pg-ci; do
   docker compose -p "$p" down -v --remove-orphans || { echo "No se pudo retirar $p" >&2; status=1; }
  done
 fi
 cd "$root"
 [[ -z "$tmp" ]] || rm -rf -- "$tmp"
 rmdir "$lock" || status=1
 exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
# Rechazar cualquier recurso preexistente, incluso parado. Nunca limpiar por adelantado.
for p in wesports-pg-ci wesports-restore-ci; do
 for kind in volume network container; do
  case "$kind" in
   volume) ids="$(docker volume ls -q --filter "label=com.docker.compose.project=$p")";;
   network) ids="$(docker network ls -q --filter "label=com.docker.compose.project=$p")";;
   container) ids="$(docker ps -aq --filter "label=com.docker.compose.project=$p")";;
  esac
  [[ -z "$ids" ]] || { echo "Proyecto $p ya existe ($kind). No se modificó." >&2; exit 1; }
 done
done
tmp="$(mktemp -d)"
mkdir "$tmp/source"
git archive --format=tar "$commit" | tar -xf - -C "$tmp/source"
cd "$tmp/source"
# Cambiar sólo el puerto de la copia temporal, no el compose del repositorio.
python3 - <<'PY'
from pathlib import Path
p=Path('docker-compose.yml')
s=p.read_text(encoding='utf-8')
old='127.0.0.1:3000:3000'
assert s.count(old)==1, 'Puerto Compose no reconocido'
p.write_text(s.replace(old,'127.0.0.1:33001:3000'),encoding='utf-8')
PY
unset COMPOSE_FILE COMPOSE_ENV_FILES COMPOSE_PROFILES
export COMPOSE_DISABLE_ENV_FILE=1 COMPOSE_PROJECT_NAME=wesports-pg-ci
export WESPORTS_SMOKE_ORIGIN=http://localhost:33001 APP_ORIGIN=http://localhost:33001
export COOKIE_SECURE=false TRUSTED_PROXY_IP='' ALLOW_SIGNUP=true ENABLE_UPLOADS=true
export SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
export POSTGRES_OWNER_PASSWORD="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
export POSTGRES_APP_PASSWORD="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
echo "Validación integral del commit $commit"
owned=1
docker compose up -d --build --wait --wait-timeout 180
[[ "$(docker compose port app 3000 | tr -d '\r')" == '127.0.0.1:33001' ]] || exit 1
id="$(docker compose ps -q postgres)"
test -n "$id"
test "$(docker inspect --format '{{json .HostConfig.PortBindings}}' "$id")" = '{}' || test "$(docker inspect --format '{{json .HostConfig.PortBindings}}' "$id")" = 'null'
test "$(docker compose exec -T app id -u | tr -d '\r\n')" != 0
docker compose exec -T app node -e "const d=require('./src/database');d().then(async()=>{try{const r=await d.query('SELECT rolsuper,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user');if(r.rows[0].rolsuper||r.rows[0].rolcreatedb||r.rows[0].rolcreaterole)throw Error('Permisos excesivos')}finally{await d.close()}}).catch(()=>process.exit(1))"
echo '1/5 HTTP y persistencia de sesión'
node scripts/compose-smoke.js
echo '2/5 Transacciones con cuenta limitada'
docker compose exec -T -e WESPORTS_CI_TRANSACTION=1 app node - < scripts/compose-transaction-smoke.js
echo '3/5 Chromium'
npm install --prefix "$tmp/browser" --no-audit --no-fund --ignore-scripts playwright@1.56.1
node "$tmp/browser/node_modules/playwright/cli.js" install chromium
if command -v cygpath >/dev/null 2>&1; then
 export NODE_PATH="$(cygpath -am "$tmp/browser/node_modules")"
else
 export NODE_PATH="$tmp/browser/node_modules"
fi
node scripts/browser-smoke.js
echo '4/5 Estructura XLSX'
python3 - <<'PY'
import zipfile, xml.etree.ElementTree as ET
with zipfile.ZipFile('ui-screenshots/reports-example.xlsx') as f:
    assert f.testzip() is None
    for name in f.namelist():
        if name.endswith(('.xml','.rels')): ET.fromstring(f.read(name))
    ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    root=ET.fromstring(f.read('xl/workbook.xml'))
    assert [s.attrib['name'] for s in root.findall('s:sheets/s:sheet',ns)]==['Resumen','Mensual','Por modelo','Ventas']
    sheet=ET.fromstring(f.read('xl/worksheets/sheet4.xml'))
    assert not sheet.findall('.//s:f',ns)
    assert any(c.find('s:v',ns) is not None and c.find('s:v',ns).text=='125.50' for c in sheet.findall('.//s:c',ns))
print('XLSX: ZIP, XML, hojas y celdas numéricas correctos')
PY
echo '5/5 Respaldo y restauración aislada'
bash scripts/backup-smoke.sh
echo "INTEGRACION LOCAL APROBADA: $commit"
