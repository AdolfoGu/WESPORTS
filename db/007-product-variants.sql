BEGIN;
SET LOCAL search_path TO wesports, pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM schema_version WHERE version=6) THEN RAISE EXCEPTION 'Se requiere esquema 6'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS product_variants(
 id entity_id PRIMARY KEY,
 product_id entity_id NOT NULL REFERENCES catalog(id) ON DELETE RESTRICT,
 sku text NOT NULL CHECK(sku ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$'),
 size_label text CHECK(size_label IS NULL OR (length(size_label) BETWEEN 1 AND 60 AND size_label=btrim(size_label))),
 color_label text CHECK(color_label IS NULL OR (length(color_label) BETWEEN 1 AND 60 AND color_label=btrim(color_label))),
 barcode text CHECK(barcode IS NULL OR barcode ~ '^[0-9]{8,14}$'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS variant_sku_ci ON product_variants(lower(sku));
CREATE UNIQUE INDEX IF NOT EXISTS variant_barcode_unique ON product_variants(barcode) WHERE barcode IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS variant_combination_ci ON product_variants(product_id,lower(coalesce(size_label,'')),lower(coalesce(color_label,'')));
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT,UPDATE,DELETE ON product_variants TO wesports_app;
 END IF;
END $$;
INSERT INTO schema_version(version) VALUES(7) ON CONFLICT DO NOTHING;
COMMIT;
