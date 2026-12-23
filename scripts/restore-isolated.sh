#!/usr/bin/env bash
# Restauración sólo en proyecto NUEVO. No borra ni sobrescribe el origen.
set -euo pipefail
umask 077
[[ $# == 2 ]] || { echo "Uso: bash scripts/restore-isolated.sh wesports-restore-NUEVO DIRECTORIO_RESPALDO" >&2; exit 1; }
project="$1"; src="$2"
[[ "$project" =~ ^wesports-restore-[a-z0-9][a-z0-9_-]*$ && -d "$src" ]] || exit 1
(cd "$src" && sha256sum database.dump uploads.tar manifest.json | cmp - SHA256SUMS)
python3 - "$src/manifest.json" <<'PY'
import json,sys
with open(sys.argv[1],encoding='utf-8') as f:
    if json.load(f).get('schema')!=21: raise SystemExit('Respaldo requiere su versión original de WESPORTS; se esperaba esquema 21')
PY
python3 - "$src/uploads.tar" <<'PY'
import re,sys,tarfile
seen=set()
with tarfile.open(sys.argv[1],'r:') as archive:
    for m in archive:
        if m.name in ('.','./') and m.isdir(): continue
        n=m.name.removeprefix('./')
        if not m.isfile() or not re.fullmatch(r'[a-zA-Z0-9_-]+\.(?:png|jpe?g)',n,re.I) or n in seen or m.size>5*1024*1024:
            raise SystemExit('Archivo de imágenes no admitido en respaldo')
        seen.add(n)
PY
for kind in volume network container; do
 case "$kind" in volume) ids=$(docker volume ls -q --filter "label=com.docker.compose.project=$project");; network) ids=$(docker network ls -q --filter "label=com.docker.compose.project=$project");; container) ids=$(docker ps -aq --filter "label=com.docker.compose.project=$project");; esac
 [[ -z "$ids" ]] || { echo "Proyecto destino ya existe ($kind). Usa un nombre nuevo." >&2; exit 1; }
done
dc(){ docker compose -p "$project" "$@"; }
dc up -d --wait --wait-timeout 180 postgres
# Restaurar exclusivamente respaldos propios confiables.
dc exec -T postgres pg_restore -U wesports_owner -d wesports --data-only --disable-triggers --single-transaction --exit-on-error < "$src/database.dump"
dc run --rm --no-deps --build -T app sh -c 'test -z "$(ls -A /usr/src/app/uploads)" && tar -xf - --no-same-owner --no-same-permissions -C /usr/src/app/uploads' < "$src/uploads.tar"
dc run --rm --no-deps -T app node src/cli/verify-backup.js | cmp - "$src/manifest.json"
# El manifiesto de esquema 21 conserva las huellas de pedidos y promociones; la auditoría posterior detecta incoherencias
# que no se deducen sólo de conteos/huellas. Nunca arranca la app del destino.
if ! dc run --rm --no-deps -T app npm run --silent audit:integrity; then
 echo 'Restauración no aceptada: auditoría de integridad fallida. Conservar destino aislado para diagnóstico; no iniciar la aplicación.' >&2
 exit 1
fi
echo 'Restauración aislada verificada: manifiesto e integridad. PostgreSQL iniciado; la aplicación no se inicia automáticamente.'
