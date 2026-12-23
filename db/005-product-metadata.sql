BEGIN;
SET LOCAL search_path TO wesports, pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM schema_version WHERE version=4) THEN RAISE EXCEPTION 'Se requiere esquema v4'; END IF;
END $$;
ALTER TABLE catalog ADD COLUMN IF NOT EXISTS product_name text CHECK(product_name IS NULL OR (length(btrim(product_name)) BETWEEN 1 AND 150));
ALTER TABLE catalog ADD COLUMN IF NOT EXISTS category text CHECK(category IS NULL OR (length(btrim(category)) BETWEEN 1 AND 100));
ALTER TABLE catalog ADD COLUMN IF NOT EXISTS brand text CHECK(brand IS NULL OR (length(btrim(brand)) BETWEEN 1 AND 100));
INSERT INTO schema_version(version) VALUES(5) ON CONFLICT DO NOTHING;
COMMIT;
