-- Migración aditiva; ejecutar como propietario antes de arrancar v1.3.1.
BEGIN;
SET LOCAL search_path TO wesports, pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM schema_version WHERE version=1) THEN
  RAISE EXCEPTION 'Se requiere el esquema v1';
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS sessions (
 sid_hash text PRIMARY KEY CHECK(sid_hash ~ '^[0-9a-f]{64}$'),
 data jsonb NOT NULL CHECK(jsonb_typeof(data)='object' AND octet_length(data::text)<=32768),
 expires_at timestamptz NOT NULL,
 revoked boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT,UPDATE,DELETE ON wesports.sessions TO wesports_app;
 END IF;
END $$;
INSERT INTO schema_version(version) VALUES(2) ON CONFLICT DO NOTHING;
COMMIT;
