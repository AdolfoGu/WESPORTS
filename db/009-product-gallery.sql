BEGIN;
SET LOCAL search_path TO wesports, pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM schema_version WHERE version=8) THEN RAISE EXCEPTION 'Se requiere esquema 8'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS product_images(
 id entity_id PRIMARY KEY,
 product_id entity_id NOT NULL REFERENCES catalog(id) ON DELETE RESTRICT,
 slot integer NOT NULL CHECK(slot BETWEEN 1 AND 5),
 filename text NOT NULL UNIQUE CHECK(filename ~* '^[a-zA-Z0-9_-]+\.(png|jpg|jpeg)$'),
 path text NOT NULL CHECK(path='/img/up/'||filename),
 originalname text NOT NULL,
 mimetype text NOT NULL CHECK(mimetype IN ('image/png','image/jpeg')),
 size integer NOT NULL CHECK(size BETWEEN 0 AND 5242880),
 UNIQUE(product_id,slot)
);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT,UPDATE,DELETE ON product_images TO wesports_app;
 END IF;
END $$;
INSERT INTO schema_version(version) VALUES(9) ON CONFLICT DO NOTHING;
COMMIT;
