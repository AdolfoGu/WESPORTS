-- RC4.2 incremento 2: migración candidata, todavía no montada en Compose.
-- Ejecutar únicamente en laboratorio hasta completar integración, auditoría y respaldo.
BEGIN;
SET LOCAL search_path TO wesports,pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=16) OR EXISTS(SELECT 1 FROM schema_version WHERE version>17) THEN
  RAISE EXCEPTION 'Se requiere esquema 16 o 17';
 END IF;
END $$;
-- Identificadores estables: un cambio de nombre conserva identidad; recrear una clasificación no.
ALTER TABLE product_categories ADD COLUMN IF NOT EXISTS promotion_identity uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE product_brands ADD COLUMN IF NOT EXISTS promotion_identity uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS category_promotion_identity ON product_categories(promotion_identity);
CREATE UNIQUE INDEX IF NOT EXISTS brand_promotion_identity ON product_brands(promotion_identity);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  REVOKE UPDATE ON product_categories,product_brands FROM wesports_app;
  GRANT UPDATE(name) ON product_categories,product_brands TO wesports_app;
 END IF;
END $$;
-- Cada revisión conserva la configuración completa y su autor. No se sobrescribe ni borra.
CREATE TABLE IF NOT EXISTS pos_promotion_revisions(
 promotion_id entity_id NOT NULL,
 revision integer NOT NULL CHECK(revision BETWEEN 1 AND 2147483647),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 100 AND name=btrim(name) AND name !~ '[[:cntrl:]]'),
 scope text NOT NULL CHECK(scope IN ('all','product','sku','brand','category')),
 target text,
 discount_bps integer NOT NULL CHECK(discount_bps BETWEEN 1 AND 10000),
 priority integer NOT NULL CHECK(priority BETWEEN 0 AND 1000),
 enabled boolean NOT NULL,
 starts_at timestamptz NOT NULL CHECK(isfinite(starts_at) AND starts_at>=TIMESTAMPTZ '1970-01-01 00:00:00+00'),
 ends_at timestamptz NOT NULL CHECK(isfinite(ends_at)),
 actor_id entity_id NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(promotion_id,revision),
 CHECK(starts_at<ends_at),
 CHECK((scope='all' AND target IS NULL) OR (scope<>'all' AND target IS NOT NULL AND length(target) BETWEEN 1 AND 100 AND target=btrim(target) AND target !~ '[[:cntrl:]]'))
);
CREATE INDEX IF NOT EXISTS pos_promotion_revision_latest ON pos_promotion_revisions(promotion_id,revision DESC);
-- Serializa escrituras de reglas. La misma clave debe proteger futuras cotizaciones/checkout.
CREATE OR REPLACE FUNCTION wesports.guard_pos_promotion_revision() RETURNS trigger
LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $p$
DECLARE previous integer;
BEGIN
 PERFORM pg_advisory_xact_lock(41723,172);
 IF NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.actor_id AND role='admin') THEN
  RAISE EXCEPTION 'Se requiere administrador' USING ERRCODE='42501';
 END IF;
 SELECT max(revision) INTO previous FROM pos_promotion_revisions WHERE promotion_id=NEW.promotion_id;
 IF NEW.revision::bigint<>coalesce(previous,0)::bigint+1 THEN
  RAISE EXCEPTION 'Revision de promocion incompatible' USING ERRCODE='23514';
 END IF;
 IF previous IS NULL AND (SELECT count(DISTINCT promotion_id) FROM pos_promotion_revisions)>=1000 THEN
  RAISE EXCEPTION 'Limite de promociones alcanzado' USING ERRCODE='23514';
 END IF;
 NEW.recorded_at:=clock_timestamp();
 RETURN NEW;
END $p$;
DROP TRIGGER IF EXISTS guard_pos_promotion_revision ON pos_promotion_revisions;
CREATE TRIGGER guard_pos_promotion_revision BEFORE INSERT ON pos_promotion_revisions FOR EACH ROW EXECUTE FUNCTION wesports.guard_pos_promotion_revision();
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT ON pos_promotion_revisions TO wesports_app;
  REVOKE UPDATE,DELETE,TRUNCATE ON pos_promotion_revisions FROM wesports_app;
 END IF;
END $$;
-- Evidencia de promoción por partida. NULL conserva operaciones de esquemas 15/16.
ALTER TABLE pos_receipt_lines ADD COLUMN IF NOT EXISTS promotion_id entity_id;
ALTER TABLE pos_receipt_lines ADD COLUMN IF NOT EXISTS promotion_revision integer;
ALTER TABLE pos_receipt_lines ADD COLUMN IF NOT EXISTS promotion_bps integer;
DO $evidence$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='pos_line_promotion_fk' AND conrelid='wesports.pos_receipt_lines'::regclass) THEN
  ALTER TABLE pos_receipt_lines ADD CONSTRAINT pos_line_promotion_fk FOREIGN KEY(promotion_id,promotion_revision) REFERENCES pos_promotion_revisions(promotion_id,revision) ON DELETE RESTRICT;
  ALTER TABLE pos_receipt_lines ADD CONSTRAINT pos_line_promotion_complete CHECK(
   (promotion_id IS NULL AND promotion_revision IS NULL AND promotion_bps IS NULL) OR
   (promotion_id IS NOT NULL AND promotion_revision IS NOT NULL AND promotion_bps IS NOT NULL AND promotion_bps BETWEEN 1 AND 10000 AND original_price_cents IS NOT NULL));
 END IF;
END $evidence$;
CREATE OR REPLACE FUNCTION wesports.check_pos_receipt() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $pos$
DECLARE rid entity_id; r pos_receipts%ROWTYPE; n bigint; actual numeric; invalid bigint;
BEGIN
 IF TG_TABLE_NAME='pos_receipts' THEN rid:=NEW.id; ELSE rid:=NEW.receipt_id; END IF;
 SELECT * INTO r FROM pos_receipts WHERE id=rid;
 SELECT count(*),coalesce(sum(s.cantidad::numeric*s.price_cents),0),
 count(*) FILTER(WHERE s.user_id<>r.user_id OR s.status<>'confirmed' OR s.price_cents IS NULL OR s.inventory_id IS NULL
 OR (r.discount_bps>0 AND (l.original_price_cents IS NULL OR l.promotion_id IS NOT NULL))
 OR (l.promotion_id IS NOT NULL AND (p.promotion_id IS NULL OR p.discount_bps IS DISTINCT FROM l.promotion_bps OR NOT p.enabled OR r.registered_at<p.starts_at OR r.registered_at>=p.ends_at))
 OR (l.original_price_cents IS NOT NULL AND s.price_cents IS DISTINCT FROM (l.original_price_cents::bigint*(10000-coalesce(l.promotion_bps,r.discount_bps))+5000)/10000))
 INTO n,actual,invalid FROM pos_receipt_lines l JOIN sales s ON s.id=l.sale_id
 LEFT JOIN pos_promotion_revisions p ON p.promotion_id=l.promotion_id AND p.revision=l.promotion_revision WHERE l.receipt_id=rid;
 IF n NOT BETWEEN 1 AND 40 OR actual<>r.total_cents OR invalid<>0 THEN RAISE EXCEPTION 'Operacion POS sin partidas validas o importe descuadrado' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $pos$;
INSERT INTO schema_version(version) VALUES(17) ON CONFLICT DO NOTHING;
COMMIT;
