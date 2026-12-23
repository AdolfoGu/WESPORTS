#!/usr/bin/env bash
# CI efímero exclusivamente.
set -euo pipefail
[[ "$COMPOSE_PROJECT_NAME" == wesports-pg-ci ]] || exit 1
target=wesports-restore-ci
tmp=$(mktemp -d)
trap 'docker compose -p "$target" down -v --remove-orphans >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
docker compose -p "$COMPOSE_PROJECT_NAME" stop app
bash scripts/backup.sh "$COMPOSE_PROJECT_NAME" "$tmp/backup"
bash scripts/restore-isolated.sh "$target" "$tmp/backup"
docker compose -p "$target" exec -T postgres psql -U wesports_owner -d wesports -Atq -v ON_ERROR_STOP=1 -c 'SELECT (SELECT count(*) FROM wesports.sessions)=0 AND (SELECT count(*) FROM wesports.rate_limits)=0 AND (SELECT max(version) FROM wesports.schema_version)=21 AND EXISTS(SELECT 1 FROM wesports.pos_refunds) AND EXISTS(SELECT 1 FROM wesports.pos_customers) AND EXISTS(SELECT 1 FROM wesports.pos_credit_entries WHERE kind='"'"'payment'"'"') AND EXISTS(SELECT 1 FROM wesports.pos_cash_entries WHERE receipt_id IS NOT NULL) AND EXISTS(SELECT 1 FROM wesports.pos_cash_sessions WHERE closed_at IS NOT NULL) AND EXISTS(SELECT 1 FROM wesports.pos_receipt_lines WHERE promotion_id IS NOT NULL) AND EXISTS(SELECT 1 FROM wesports.pos_promotion_revisions) AND EXISTS(SELECT 1 FROM wesports.pos_receipt_lines WHERE quantity_segment='"'"'discounted'"'"')' | grep -qx t
if bash scripts/restore-isolated.sh "$target" "$tmp/backup"; then echo 'Se permitió sobrescritura' >&2; exit 1; fi
echo 'Respaldo y restauración aislada: conteos, imágenes, esquema, sesiones excluidas y rechazo de sobrescritura correctos.'
