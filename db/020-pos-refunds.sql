-- RC7: devolución integral trazable. No se reescriben importes de venta.
BEGIN;
SET LOCAL search_path TO wesports,pg_catalog;
DO $version$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=19) OR EXISTS(SELECT 1 FROM schema_version WHERE version>20) THEN RAISE EXCEPTION 'Se requiere esquema 19 o 20'; END IF;
END $version$;
CREATE TABLE IF NOT EXISTS pos_refunds(
 id entity_id PRIMARY KEY, receipt_id entity_id NOT NULL UNIQUE REFERENCES pos_receipts(id) ON DELETE RESTRICT,
 user_id entity_id NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 session_id entity_id NOT NULL REFERENCES pos_cash_sessions(id) ON DELETE RESTRICT,
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 200 AND reason=btrim(reason) AND reason !~ '[[:cntrl:]]'),
 registered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 total_cents integer NOT NULL CHECK(total_cents BETWEEN 0 AND 999999999),
 cash_cents integer NOT NULL CHECK(cash_cents BETWEEN 0 AND 999999999),
 card_cents integer NOT NULL CHECK(card_cents BETWEEN 0 AND 999999999),
 transfer_cents integer NOT NULL CHECK(transfer_cents BETWEEN 0 AND 999999999),
 CHECK(cash_cents::bigint+card_cents+transfer_cents=total_cents)
);
CREATE INDEX IF NOT EXISTS pos_refunds_session_idx ON pos_refunds(session_id,registered_at,id);
-- La devolución en efectivo es un egreso asociado al registro inmutable de devolución.
CREATE OR REPLACE FUNCTION wesports.pos_cash_expected(sid entity_id) RETURNS bigint LANGUAGE sql STABLE SET search_path=wesports,pg_catalog AS $balance$
 SELECT s.opening_cents+coalesce((SELECT sum(CASE WHEN e.kind='withdrawal' THEN -e.amount_cents ELSE e.amount_cents END) FROM pos_cash_entries e WHERE e.session_id=s.id),0)::bigint-coalesce((SELECT sum(f.cash_cents) FROM pos_refunds f WHERE f.session_id=s.id),0)::bigint FROM pos_cash_sessions s WHERE s.id=sid
$balance$;
CREATE OR REPLACE FUNCTION wesports.guard_pos_refund() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $refund$
DECLARE s pos_cash_sessions%ROWTYPE; r pos_receipts%ROWTYPE;
BEGIN
 SELECT * INTO s FROM pos_cash_sessions WHERE id=NEW.session_id FOR UPDATE;
 IF NOT FOUND OR s.closed_at IS NOT NULL OR s.user_id<>NEW.user_id THEN RAISE EXCEPTION 'Caja de devolucion invalida' USING ERRCODE='23514'; END IF;
 SELECT * INTO r FROM pos_receipts WHERE id=NEW.receipt_id;
 IF NOT FOUND OR r.user_id<>NEW.user_id OR r.total_cents<>NEW.total_cents OR r.cash_received_cents-r.change_cents<>NEW.cash_cents OR r.card_cents<>NEW.card_cents OR r.transfer_cents<>NEW.transfer_cents OR NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.user_id AND role IN ('admin','ventas')) THEN
  RAISE EXCEPTION 'Devolucion incompatible con recibo' USING ERRCODE='23514';
 END IF;
 IF NEW.cash_cents>wesports.pos_cash_expected(s.id) THEN RAISE EXCEPTION 'Efectivo insuficiente para devolver' USING ERRCODE='23514'; END IF;
 NEW.registered_at:=clock_timestamp();
 RETURN NEW;
END $refund$;
DROP TRIGGER IF EXISTS pos_refund_guard ON pos_refunds;
CREATE TRIGGER pos_refund_guard BEFORE INSERT ON pos_refunds FOR EACH ROW EXECUTE FUNCTION wesports.guard_pos_refund();
-- Única excepción a la inmutabilidad de ventas pagadas: devolución integral registrada.
CREATE OR REPLACE FUNCTION wesports.guard_paid_sale() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $paid$
BEGIN
 IF EXISTS(SELECT 1 FROM pos_receipt_lines WHERE sale_id=OLD.id) THEN
  IF TG_OP='UPDATE' THEN
   IF OLD.status='confirmed' AND NEW.status='cancelled' AND NEW.cancelled_by=OLD.user_id AND NEW.cancelled_at IS NOT NULL
      AND (to_jsonb(NEW)-ARRAY['status','cancelled_at','cancelled_by'])=(to_jsonb(OLD)-ARRAY['status','cancelled_at','cancelled_by'])
      AND EXISTS(SELECT 1 FROM pos_receipt_lines l JOIN pos_refunds f ON f.receipt_id=l.receipt_id WHERE l.sale_id=OLD.id AND f.user_id=OLD.user_id)
   THEN RETURN NEW;END IF;
  END IF;
  RAISE EXCEPTION 'Venta POS pagada: requiere devolucion integral' USING ERRCODE='23514';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;
 RETURN NEW;
END $paid$;
CREATE OR REPLACE FUNCTION wesports.check_pos_refund() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $check$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pos_receipt_lines WHERE receipt_id=NEW.receipt_id)
 OR EXISTS(SELECT 1 FROM pos_receipt_lines l JOIN sales s ON s.id=l.sale_id WHERE l.receipt_id=NEW.receipt_id AND (
 s.status<>'cancelled' OR s.cancelled_by IS DISTINCT FROM NEW.user_id OR NOT EXISTS(
 SELECT 1 FROM inventory_movements m WHERE m.sale_id=s.id AND m.kind='cancel' AND m.inventory_id=s.inventory_id AND m.actor_id=NEW.user_id AND m.after_qty-m.before_qty=s.cantidad AND m.reason='Devolucion POS '||NEW.id::text
 )))
 THEN RAISE EXCEPTION 'Devolucion sin restitucion integral' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $check$;
DROP TRIGGER IF EXISTS pos_refund_complete ON pos_refunds;
CREATE CONSTRAINT TRIGGER pos_refund_complete AFTER INSERT ON pos_refunds DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wesports.check_pos_refund();
DO $permissions$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT ON pos_refunds TO wesports_app;
  REVOKE UPDATE,DELETE,TRUNCATE ON pos_refunds FROM wesports_app;
 END IF;
END $permissions$;
INSERT INTO schema_version(version) VALUES(20) ON CONFLICT DO NOTHING;
COMMIT;
