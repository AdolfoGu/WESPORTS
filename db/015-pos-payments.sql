-- Adición de operaciones POS pagadas; ninguna venta previa se modifica.
BEGIN;
SET LOCAL search_path TO wesports,pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=14) OR EXISTS(SELECT 1 FROM schema_version WHERE version>15) THEN RAISE EXCEPTION 'Se requiere esquema 14 o 15'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS pos_receipts(
 id entity_id PRIMARY KEY, user_id entity_id NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 registered_at timestamptz NOT NULL,
 total_cents integer NOT NULL CHECK(total_cents BETWEEN 0 AND 999999999),
 cash_received_cents integer NOT NULL CHECK(cash_received_cents BETWEEN 0 AND 999999999),
 card_cents integer NOT NULL CHECK(card_cents BETWEEN 0 AND 999999999),
 transfer_cents integer NOT NULL CHECK(transfer_cents BETWEEN 0 AND 999999999),
 change_cents integer NOT NULL CHECK(change_cents BETWEEN 0 AND cash_received_cents),
 CHECK(card_cents::bigint+transfer_cents<=total_cents),
 CHECK(cash_received_cents::bigint+card_cents+transfer_cents-change_cents=total_cents)
);
CREATE INDEX IF NOT EXISTS pos_receipts_user_idx ON pos_receipts(user_id,registered_at DESC);
CREATE TABLE IF NOT EXISTS pos_receipt_lines(
 receipt_id entity_id NOT NULL REFERENCES pos_receipts(id) ON DELETE RESTRICT,
 sale_id entity_id PRIMARY KEY REFERENCES sales(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS pos_receipt_lines_receipt_idx ON pos_receipt_lines(receipt_id);
-- La operación y sus partidas deben cuadrar al COMMIT, no sólo en la aplicación.
CREATE OR REPLACE FUNCTION wesports.check_pos_receipt() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $pos$
DECLARE rid entity_id; r pos_receipts%ROWTYPE; n bigint; actual numeric; invalid bigint;
BEGIN
 IF TG_TABLE_NAME='pos_receipts' THEN rid:=NEW.id; ELSE rid:=NEW.receipt_id; END IF;
 SELECT * INTO r FROM pos_receipts WHERE id=rid;
 SELECT count(*),coalesce(sum(s.cantidad::numeric*s.price_cents),0),
 count(*) FILTER(WHERE s.user_id<>r.user_id OR s.status<>'confirmed' OR s.price_cents IS NULL OR s.inventory_id IS NULL)
 INTO n,actual,invalid FROM pos_receipt_lines l JOIN sales s ON s.id=l.sale_id WHERE l.receipt_id=rid;
 IF n NOT BETWEEN 1 AND 40 OR actual<>r.total_cents OR invalid<>0 THEN RAISE EXCEPTION 'Operación POS sin partidas válidas o importe descuadrado' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $pos$;
DROP TRIGGER IF EXISTS pos_receipt_balance ON pos_receipts;
CREATE CONSTRAINT TRIGGER pos_receipt_balance AFTER INSERT ON pos_receipts DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wesports.check_pos_receipt();
DROP TRIGGER IF EXISTS pos_receipt_line_balance ON pos_receipt_lines;
CREATE CONSTRAINT TRIGGER pos_receipt_line_balance AFTER INSERT ON pos_receipt_lines DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wesports.check_pos_receipt();
-- Hasta devoluciones integrales, impedir la mutación de ventas pagadas, incluidos importes.
CREATE OR REPLACE FUNCTION wesports.guard_paid_sale() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $pos$
BEGIN
 IF EXISTS(SELECT 1 FROM pos_receipt_lines WHERE sale_id=OLD.id) THEN
  RAISE EXCEPTION 'Venta POS pagada: requiere devolución integral' USING ERRCODE='23514';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $pos$;
DROP TRIGGER IF EXISTS guard_paid_sale ON sales;
CREATE TRIGGER guard_paid_sale BEFORE UPDATE OR DELETE ON sales FOR EACH ROW EXECUTE FUNCTION wesports.guard_paid_sale();
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT ON pos_receipts,pos_receipt_lines TO wesports_app;
  REVOKE UPDATE,DELETE,TRUNCATE ON pos_receipts,pos_receipt_lines FROM wesports_app;
 END IF;
END $$;
INSERT INTO schema_version(version) VALUES(15) ON CONFLICT DO NOTHING;
COMMIT;
