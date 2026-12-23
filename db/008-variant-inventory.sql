BEGIN;
SET LOCAL search_path TO wesports, pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM schema_version WHERE version=7) THEN RAISE EXCEPTION 'Se requiere esquema 7'; END IF;
END $$;
ALTER TABLE inventory ADD COLUMN IF NOT EXISTS variant_id entity_id;
CREATE UNIQUE INDEX IF NOT EXISTS inventory_variant_unique ON inventory(variant_id) WHERE variant_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS variant_id_sku_unique ON product_variants(id,sku);
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM schema_version WHERE version=8) THEN
  ALTER TABLE inventory ADD CONSTRAINT inventory_variant_code_fk FOREIGN KEY(variant_id,codigo) REFERENCES product_variants(id,sku) ON UPDATE RESTRICT ON DELETE RESTRICT;
 END IF;
END $$;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS variant_product_code text;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS variant_size text;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS variant_color text;
INSERT INTO schema_version(version) VALUES(8) ON CONFLICT DO NOTHING;
COMMIT;
