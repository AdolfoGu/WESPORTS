#!/bin/bash
(
set -euo pipefail
if [[ -z "$POSTGRES_APP_PASSWORD" || "${#POSTGRES_APP_PASSWORD}" -lt 16 ]]; then
 echo 'POSTGRES_APP_PASSWORD debe tener al menos 16 caracteres' >&2;exit 1
fi
# El password se toma del entorno, sin aparecer en argv ni imprimirse.
psql --no-psqlrc --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv app_password POSTGRES_APP_PASSWORD
SELECT format('CREATE ROLE wesports_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD %L', :'app_password') \gexec
REVOKE ALL ON DATABASE wesports FROM PUBLIC;
GRANT CONNECT ON DATABASE wesports TO wesports_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA wesports FROM PUBLIC;
GRANT USAGE ON SCHEMA wesports TO wesports_app;
GRANT SELECT ON wesports.schema_version TO wesports_app;
GRANT SELECT,INSERT,UPDATE ON wesports.users TO wesports_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON wesports.catalog,wesports.inventory,wesports.orders,wesports.order_items TO wesports_app;
GRANT SELECT,INSERT,UPDATE ON wesports.sales TO wesports_app;
SQL

)
