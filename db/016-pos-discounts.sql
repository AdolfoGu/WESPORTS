-- RC4.1: descuento porcentual unitario; conservar ventas y pagos anteriores.
BEGIN;
SET LOCAL search_path TO wesports,pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=15) OR EXISTS(SELECT 1 FROM schema_version WHERE version>16) THEN RAISE EXCEPTION 'Se requiere esquema 15 o 16'; END IF;
END $$;
ALTER TABLE pos_receipts ADD COLUMN IF NOT EXISTS discount_bps integer NOT NULL DEFAULT 0 CHECK(discount_bps BETWEEN 0 AND 10000);
ALTER TABLE pos_receipts ADD COLUMN IF NOT EXISTS discount_reason text;
ALTER TABLE pos_receipt_lines ADD COLUMN IF NOT EXISTS original_price_cents integer CHECK(original_price_cents BETWEEN 0 AND 999999999);
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=16) THEN
  ALTER TABLE pos_receipts ADD CONSTRAINT pos_discount_reason_check CHECK((discount_bps=0 AND discount_reason IS NULL) OR (discount_bps>0 AND discount_reason IS NOT NULL AND length(btrim(discount_reason)) BETWEEN 1 AND 200 AND discount_reason=btrim(discount_reason)));
 END IF;
END $$;
CREATE OR REPLACE FUNCTION wesports.check_pos_receipt() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $pos$
DECLARE rid entity_id; r pos_receipts%ROWTYPE; n bigint; actual numeric; invalid bigint;
BEGIN
 IF TG_TABLE_NAME='pos_receipts' THEN rid:=NEW.id; ELSE rid:=NEW.receipt_id; END IF;
 SELECT * INTO r FROM pos_receipts WHERE id=rid;
 SELECT count(*),coalesce(sum(s.cantidad::numeric*s.price_cents),0),
 count(*) FILTER(WHERE s.user_id<>r.user_id OR s.status<>'confirmed' OR s.price_cents IS NULL OR s.inventory_id IS NULL OR (r.discount_bps>0 AND l.original_price_cents IS NULL) OR (l.original_price_cents IS NOT NULL AND s.price_cents<>(l.original_price_cents::bigint*(10000-r.discount_bps)+5000)/10000))
 INTO n,actual,invalid FROM pos_receipt_lines l JOIN sales s ON s.id=l.sale_id WHERE l.receipt_id=rid;
 IF n NOT BETWEEN 1 AND 40 OR actual<>r.total_cents OR invalid<>0 THEN RAISE EXCEPTION 'Operación POS sin partidas válidas o importe descuadrado' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $pos$;

INSERT INTO schema_version(version) VALUES(16) ON CONFLICT DO NOTHING;
COMMIT;
