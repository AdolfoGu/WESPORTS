-- RC5 candidata: habilitar sólo después de validación integral y respaldo restaurado.
BEGIN;
SET LOCAL search_path TO wesports,pg_catalog;
DO $version$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=18) OR EXISTS(SELECT 1 FROM schema_version WHERE version>19) THEN RAISE EXCEPTION 'Se requiere esquema 18 o 19'; END IF;
END $version$;
ALTER TABLE pos_receipts ADD COLUMN IF NOT EXISTS cash_session_required boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS pos_cash_sessions(
 id entity_id PRIMARY KEY, user_id entity_id NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 opened_at timestamptz NOT NULL DEFAULT clock_timestamp(), opening_cents integer NOT NULL CHECK(opening_cents BETWEEN 0 AND 999999999),
 closed_at timestamptz, expected_cents bigint, counted_cents bigint, closing_reason text,
 CHECK((closed_at IS NULL AND expected_cents IS NULL AND counted_cents IS NULL AND closing_reason IS NULL)
 OR (closed_at IS NOT NULL AND closed_at>=opened_at AND expected_cents IS NOT NULL AND expected_cents BETWEEN 0 AND 9007199254740991 AND counted_cents IS NOT NULL AND counted_cents BETWEEN 0 AND 9007199254740991
 AND (expected_cents=counted_cents OR (closing_reason IS NOT NULL AND length(btrim(closing_reason)) BETWEEN 1 AND 200))))
);
CREATE UNIQUE INDEX IF NOT EXISTS pos_cash_one_open ON pos_cash_sessions(user_id) WHERE closed_at IS NULL;
CREATE TABLE IF NOT EXISTS pos_cash_entries(
 id entity_id PRIMARY KEY, session_id entity_id NOT NULL REFERENCES pos_cash_sessions(id) ON DELETE RESTRICT,
 kind text NOT NULL CHECK(kind IN ('deposit','withdrawal','sale')),
 amount_cents bigint NOT NULL CHECK(amount_cents BETWEEN 0 AND 999999999),
 receipt_id entity_id UNIQUE REFERENCES pos_receipts(id) ON DELETE RESTRICT,
 reason text, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((kind='sale' AND receipt_id IS NOT NULL AND reason IS NULL)
 OR (kind IN ('deposit','withdrawal') AND receipt_id IS NULL AND amount_cents>0 AND reason IS NOT NULL AND length(btrim(reason)) BETWEEN 1 AND 200))
);
CREATE INDEX IF NOT EXISTS pos_cash_entries_session ON pos_cash_entries(session_id,recorded_at,id);
CREATE OR REPLACE FUNCTION wesports.pos_cash_expected(sid entity_id) RETURNS bigint LANGUAGE sql STABLE SET search_path=wesports,pg_catalog AS $balance$
 SELECT s.opening_cents+coalesce((SELECT sum(CASE WHEN e.kind='withdrawal' THEN -e.amount_cents ELSE e.amount_cents END) FROM pos_cash_entries e WHERE e.session_id=s.id),0)::bigint FROM pos_cash_sessions s WHERE s.id=sid
$balance$;
CREATE OR REPLACE FUNCTION wesports.guard_cash_entry() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $entry$
DECLARE s pos_cash_sessions%ROWTYPE; r pos_receipts%ROWTYPE; balance bigint;
BEGIN
 SELECT * INTO s FROM pos_cash_sessions WHERE id=NEW.session_id FOR UPDATE;
 IF NOT FOUND OR s.closed_at IS NOT NULL THEN RAISE EXCEPTION 'Caja no abierta' USING ERRCODE='23514'; END IF;
 IF NEW.kind='sale' THEN
  SELECT * INTO r FROM pos_receipts WHERE id=NEW.receipt_id;
  IF NOT FOUND OR NOT r.cash_session_required OR r.user_id<>s.user_id OR r.registered_at<s.opened_at OR NEW.amount_cents<>r.cash_received_cents-r.change_cents THEN RAISE EXCEPTION 'Pago incompatible con caja' USING ERRCODE='23514'; END IF;
 END IF;
 balance:=wesports.pos_cash_expected(s.id);
 IF NEW.kind='withdrawal' AND NEW.amount_cents>balance THEN RAISE EXCEPTION 'Efectivo insuficiente' USING ERRCODE='23514'; END IF;
 IF NEW.kind<>'withdrawal' AND balance::numeric+NEW.amount_cents>9007199254740991 THEN RAISE EXCEPTION 'Saldo fuera de rango' USING ERRCODE='23514'; END IF;
 NEW.recorded_at:=clock_timestamp();
 RETURN NEW;
END $entry$;
DROP TRIGGER IF EXISTS pos_cash_entry_guard ON pos_cash_entries;
CREATE TRIGGER pos_cash_entry_guard BEFORE INSERT ON pos_cash_entries FOR EACH ROW EXECUTE FUNCTION wesports.guard_cash_entry();
CREATE OR REPLACE FUNCTION wesports.guard_cash_session() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $session$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.closed_at IS NOT NULL OR NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.user_id AND role IN ('admin','ventas')) THEN RAISE EXCEPTION 'Apertura de caja invalida' USING ERRCODE='23514'; END IF;
  NEW.opened_at:=clock_timestamp();RETURN NEW;
 END IF;
 IF OLD.closed_at IS NOT NULL OR NEW.closed_at IS NULL OR NEW.id<>OLD.id OR NEW.user_id<>OLD.user_id OR NEW.opened_at<>OLD.opened_at OR NEW.opening_cents<>OLD.opening_cents OR NEW.expected_cents IS DISTINCT FROM wesports.pos_cash_expected(OLD.id) THEN RAISE EXCEPTION 'Cierre de caja invalido' USING ERRCODE='23514'; END IF;
 NEW.closed_at:=clock_timestamp();RETURN NEW;
END $session$;
DROP TRIGGER IF EXISTS pos_cash_session_guard ON pos_cash_sessions;
CREATE TRIGGER pos_cash_session_guard BEFORE INSERT OR UPDATE ON pos_cash_sessions FOR EACH ROW EXECUTE FUNCTION wesports.guard_cash_session();
DO $permissions$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT ON pos_cash_sessions,pos_cash_entries TO wesports_app;
  REVOKE UPDATE,DELETE,TRUNCATE ON pos_cash_sessions,pos_cash_entries FROM wesports_app;
  GRANT UPDATE(closed_at,expected_cents,counted_cents,closing_reason) ON pos_cash_sessions TO wesports_app;
 END IF;
END $permissions$;
-- El recibo y su ingreso de caja se confirman en la misma transacción.
CREATE OR REPLACE FUNCTION wesports.mark_cash_receipt() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $mark$
BEGIN NEW.cash_session_required:=true;RETURN NEW;END $mark$;
DROP TRIGGER IF EXISTS pos_receipt_cash_mark ON pos_receipts;
CREATE TRIGGER pos_receipt_cash_mark BEFORE INSERT ON pos_receipts FOR EACH ROW EXECUTE FUNCTION wesports.mark_cash_receipt();
CREATE OR REPLACE FUNCTION wesports.check_cash_receipt() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $cash$
BEGIN
 IF NEW.cash_session_required AND NOT EXISTS(SELECT 1 FROM pos_cash_entries WHERE receipt_id=NEW.id AND kind='sale') THEN RAISE EXCEPTION 'Operacion sin registro en caja' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $cash$;
DROP TRIGGER IF EXISTS pos_receipt_cash_balance ON pos_receipts;
CREATE CONSTRAINT TRIGGER pos_receipt_cash_balance AFTER INSERT ON pos_receipts DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wesports.check_cash_receipt();
INSERT INTO schema_version(version) VALUES(19) ON CONFLICT DO NOTHING;
COMMIT;
