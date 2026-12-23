BEGIN;
SET LOCAL search_path TO wesports, pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM schema_version WHERE version=5) THEN RAISE EXCEPTION 'Se requiere esquema 5'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS product_categories(name text PRIMARY KEY CHECK(length(btrim(name)) BETWEEN 1 AND 100 AND name=btrim(name)));
CREATE TABLE IF NOT EXISTS product_brands(name text PRIMARY KEY CHECK(length(btrim(name)) BETWEEN 1 AND 100 AND name=btrim(name)));
CREATE UNIQUE INDEX IF NOT EXISTS category_name_ci ON product_categories(lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS brand_name_ci ON product_brands(lower(name));
LOCK TABLE catalog IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM schema_version WHERE version=6) THEN
  INSERT INTO product_categories(name) SELECT min(btrim(category) COLLATE "C") FROM catalog WHERE category IS NOT NULL GROUP BY lower(btrim(category)) ON CONFLICT DO NOTHING;
  INSERT INTO product_brands(name) SELECT min(btrim(brand) COLLATE "C") FROM catalog WHERE brand IS NOT NULL GROUP BY lower(btrim(brand)) ON CONFLICT DO NOTHING;
  UPDATE catalog c SET category=t.name FROM product_categories t WHERE lower(btrim(c.category))=lower(t.name) AND c.category IS DISTINCT FROM t.name;
  UPDATE catalog c SET brand=t.name FROM product_brands t WHERE lower(btrim(c.brand))=lower(t.name) AND c.brand IS DISTINCT FROM t.name;
  ALTER TABLE catalog ADD CONSTRAINT catalog_category_fk FOREIGN KEY(category) REFERENCES product_categories(name) ON UPDATE CASCADE ON DELETE RESTRICT;
  ALTER TABLE catalog ADD CONSTRAINT catalog_brand_fk FOREIGN KEY(brand) REFERENCES product_brands(name) ON UPDATE CASCADE ON DELETE RESTRICT;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT,UPDATE,DELETE ON product_categories,product_brands TO wesports_app;
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS catalog_category_idx ON catalog(category);
CREATE INDEX IF NOT EXISTS catalog_brand_idx ON catalog(brand);
INSERT INTO schema_version(version) VALUES(6) ON CONFLICT DO NOTHING;
COMMIT;
