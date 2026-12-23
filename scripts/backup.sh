#!/usr/bin/env bash
# Bash + Docker Compose + coreutils. Ejecutar en raíz del repositorio.
set -euo pipefail
umask 077
[[ $# == 2 ]] || { echo "Uso: bash scripts/backup.sh PROYECTO_COMPOSE DIRECTORIO_NUEVO" >&2; exit 1; }
project="$1"; dest="$2"
[[ "$project" =~ ^[a-z0-9][a-z0-9_-]*$ && -n "$dest" ]] || exit 1
dc(){ docker compose -p "$project" "$@"; }
[[ -n "$(dc ps -q --status running postgres)" ]] || { echo 'PostgreSQL fuente no está iniciado.' >&2; exit 1; }
[[ -z "$(dc ps -q --status running app)" ]] || { echo 'Detén la app antes de respaldar.' >&2; exit 1; }
mkdir -- "$dest"
trap 'echo "Respaldo incompleto: no restaurar este directorio." >&2' ERR
dc run --rm --no-deps -T app node src/cli/verify-backup.js > "$dest/manifest.json"
dc exec -T postgres pg_dump -U wesports_owner -d wesports --schema=wesports --data-only --format=custom --exclude-table-data=wesports.sessions --exclude-table-data=wesports.rate_limits --exclude-table-data=wesports.schema_version > "$dest/database.dump"
dc run --rm --no-deps -T app tar -cf - -C /usr/src/app/uploads . > "$dest/uploads.tar"
dc run --rm --no-deps -T app node src/cli/verify-backup.js > "$dest/manifest-after.json"
cmp "$dest/manifest.json" "$dest/manifest-after.json"
rm "$dest/manifest-after.json"
(cd "$dest" && sha256sum database.dump uploads.tar manifest.json > SHA256SUMS)
echo 'Respaldo completo. Contiene información confidencial; proteger y verificar restauración.'
