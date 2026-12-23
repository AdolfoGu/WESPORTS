BEGIN;
SET LOCAL search_path TO wesports, pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM schema_version WHERE version=9) THEN RAISE EXCEPTION 'Se requiere esquema 9'; END IF;
END $$;
ALTER TABLE catalog ADD COLUMN IF NOT EXISTS archived_at timestamptz;
CREATE INDEX IF NOT EXISTS catalog_active_title_idx ON catalog(title) WHERE archived_at IS NULL;
INSERT INTO schema_version(version) VALUES(10) ON CONFLICT DO NOTHING;
COMMIT;
