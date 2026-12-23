BEGIN;
SET LOCAL search_path TO wesports, pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM schema_version WHERE version=2) THEN RAISE EXCEPTION 'Se requiere esquema v2'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS rate_limits (
 bucket text PRIMARY KEY CHECK(bucket ~ '^[a-f0-9]{64}$'),
 hits integer NOT NULL CHECK(hits BETWEEN 1 AND 1000000),
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limits_expiry_idx ON rate_limits(expires_at);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
 GRANT SELECT,INSERT,UPDATE,DELETE ON wesports.rate_limits TO wesports_app;
 END IF;
END $$;
INSERT INTO schema_version(version) VALUES(3) ON CONFLICT DO NOTHING;
COMMIT;
