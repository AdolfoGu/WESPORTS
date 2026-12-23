-- RC8: clientes locales, crédito sin intereses, abonos por operación.
BEGIN;
SET LOCAL search_path TO wesports,pg_catalog;
DO $version$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=20) OR EXISTS(SELECT 1 FROM schema_version WHERE version>21) THEN RAISE EXCEPTION 'Se requiere esquema 20 o 21'; END IF;
END $version$;
CREATE TABLE IF NOT EXISTS pos_customers(
 id entity_id PRIMARY KEY, user_id entity_id NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120 AND name=btrim(name) AND name !~ '[[:cntrl:]]'),
 phone text CHECK(phone IS NULL OR (length(phone) BETWEEN 1 AND 30 AND phone=btrim(phone) AND phone !~ '[[:cntrl:]]')),
 email text CHECK(email IS NULL OR (length(email) BETWEEN 1 AND 254 AND email=btrim(email) AND email !~ '[[:cntrl:]]')),
 limit_cents integer NOT NULL CHECK(limit_cents BETWEEN 0 AND 999999999),
 enabled boolean NOT NULL DEFAULT true, revision integer NOT NULL DEFAULT 1 CHECK(revision>=1),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS pos_customers_owner ON pos_customers(user_id,lower(name),id);
ALTER TABLE pos_receipts ADD COLUMN IF NOT EXISTS customer_id entity_id REFERENCES pos_customers(id) ON DELETE RESTRICT;
ALTER TABLE pos_receipts ADD COLUMN IF NOT EXISTS credit_cents integer NOT NULL DEFAULT 0 CHECK(credit_cents BETWEEN 0 AND 999999999);
ALTER TABLE pos_refunds ADD COLUMN IF NOT EXISTS credit_cents integer NOT NULL DEFAULT 0 CHECK(credit_cents BETWEEN 0 AND 999999999);
DO $constraints$
DECLARE k text; n integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=21) THEN
  SELECT count(*),min(conname::text) INTO n,k FROM pg_constraint WHERE conrelid='wesports.pos_receipts'::regclass AND contype='c'
  AND pg_get_constraintdef(oid) LIKE '%cash_received_cents%' AND pg_get_constraintdef(oid) LIKE '%card_cents%' AND pg_get_constraintdef(oid) LIKE '%transfer_cents%' AND pg_get_constraintdef(oid) LIKE '%change_cents%' AND pg_get_constraintdef(oid) LIKE '%total_cents%';
  IF n<>1 THEN RAISE EXCEPTION 'Restriccion de pagos original no reconocida';END IF;
  EXECUTE format('ALTER TABLE wesports.pos_receipts DROP CONSTRAINT %I',k);
  ALTER TABLE pos_receipts ADD CONSTRAINT pos_receipt_credit_balance CHECK(cash_received_cents::bigint+card_cents+transfer_cents+credit_cents-change_cents=total_cents AND card_cents::bigint+transfer_cents+credit_cents<=total_cents AND (credit_cents=0 OR customer_id IS NOT NULL));
  SELECT count(*),min(conname::text) INTO n,k FROM pg_constraint WHERE conrelid='wesports.pos_refunds'::regclass AND contype='c'
  AND pg_get_constraintdef(oid) LIKE '%cash_cents%' AND pg_get_constraintdef(oid) LIKE '%card_cents%' AND pg_get_constraintdef(oid) LIKE '%transfer_cents%' AND pg_get_constraintdef(oid) LIKE '%total_cents%';
  IF n<>1 THEN RAISE EXCEPTION 'Restriccion de devolucion original no reconocida';END IF;
  EXECUTE format('ALTER TABLE wesports.pos_refunds DROP CONSTRAINT %I',k);
  ALTER TABLE pos_refunds ADD CONSTRAINT pos_refund_credit_balance CHECK(cash_cents::bigint+card_cents+transfer_cents+credit_cents=total_cents);
 END IF;
END $constraints$;
CREATE TABLE IF NOT EXISTS pos_credit_entries(
 id entity_id PRIMARY KEY, customer_id entity_id NOT NULL REFERENCES pos_customers(id) ON DELETE RESTRICT,
 receipt_id entity_id NOT NULL REFERENCES pos_receipts(id) ON DELETE RESTRICT,
 actor_id entity_id NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 kind text NOT NULL CHECK(kind IN ('charge','payment','reversal')),
 amount_cents integer NOT NULL CHECK(amount_cents BETWEEN 1 AND 999999999),
 session_id entity_id REFERENCES pos_cash_sessions(id) ON DELETE RESTRICT,
 method text, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((kind='payment' AND session_id IS NOT NULL AND method IS NOT NULL AND method IN ('cash','card','transfer'))
 OR (kind IN ('charge','reversal') AND session_id IS NULL AND method IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS pos_credit_charge_once ON pos_credit_entries(receipt_id) WHERE kind='charge';
CREATE UNIQUE INDEX IF NOT EXISTS pos_credit_reversal_once ON pos_credit_entries(receipt_id) WHERE kind='reversal';
CREATE INDEX IF NOT EXISTS pos_credit_customer_idx ON pos_credit_entries(customer_id,recorded_at,id);
CREATE INDEX IF NOT EXISTS pos_credit_receipt_idx ON pos_credit_entries(receipt_id);
CREATE INDEX IF NOT EXISTS pos_credit_session_idx ON pos_credit_entries(session_id);
CREATE OR REPLACE FUNCTION wesports.pos_customer_due(cid entity_id) RETURNS bigint LANGUAGE sql STABLE SET search_path=wesports,pg_catalog AS $due$
 SELECT coalesce(sum(CASE WHEN kind='charge' THEN amount_cents::bigint ELSE -amount_cents::bigint END),0)::bigint FROM pos_credit_entries WHERE customer_id=cid
$due$;
CREATE OR REPLACE FUNCTION wesports.pos_receipt_due(rid entity_id) RETURNS bigint LANGUAGE sql STABLE SET search_path=wesports,pg_catalog AS $due$
 SELECT coalesce(sum(CASE WHEN kind='charge' THEN amount_cents::bigint ELSE -amount_cents::bigint END),0)::bigint FROM pos_credit_entries WHERE receipt_id=rid
$due$;
CREATE OR REPLACE FUNCTION wesports.pos_cash_expected(sid entity_id) RETURNS bigint LANGUAGE sql STABLE SET search_path=wesports,pg_catalog AS $balance$
 SELECT s.opening_cents+coalesce((SELECT sum(CASE WHEN e.kind='withdrawal' THEN -e.amount_cents ELSE e.amount_cents END) FROM pos_cash_entries e WHERE e.session_id=s.id),0)::bigint
 -coalesce((SELECT sum(f.cash_cents) FROM pos_refunds f WHERE f.session_id=s.id),0)::bigint
 +coalesce((SELECT sum(p.amount_cents) FROM pos_credit_entries p WHERE p.session_id=s.id AND p.kind='payment' AND p.method='cash'),0)::bigint
 FROM pos_cash_sessions s WHERE s.id=sid
$balance$;
CREATE OR REPLACE FUNCTION wesports.guard_pos_customer() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $customer$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.user_id AND role='admin') THEN RAISE EXCEPTION 'Se requiere administrador' USING ERRCODE='42501';END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.id<>OLD.id OR NEW.user_id<>OLD.user_id OR NEW.created_at<>OLD.created_at OR NEW.revision::bigint<>OLD.revision::bigint+1 OR NEW.limit_cents<wesports.pos_customer_due(OLD.id) THEN RAISE EXCEPTION 'Revision o limite de cliente incompatible' USING ERRCODE='23514';END IF;
 ELSE
  IF NEW.revision<>1 THEN RAISE EXCEPTION 'Revision inicial invalida' USING ERRCODE='23514';END IF;
  NEW.created_at:=clock_timestamp();
 END IF;
 NEW.updated_at:=clock_timestamp();RETURN NEW;
END $customer$;
DROP TRIGGER IF EXISTS pos_customer_guard ON pos_customers;
CREATE TRIGGER pos_customer_guard BEFORE INSERT OR UPDATE ON pos_customers FOR EACH ROW EXECUTE FUNCTION wesports.guard_pos_customer();
CREATE OR REPLACE FUNCTION wesports.guard_pos_credit_entry() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $entry$
DECLARE cust pos_customers%ROWTYPE; r pos_receipts%ROWTYPE; s pos_cash_sessions%ROWTYPE; due bigint;
BEGIN
 IF NEW.kind='payment' THEN
  SELECT * INTO s FROM pos_cash_sessions WHERE id=NEW.session_id FOR UPDATE;
  IF NOT FOUND OR s.closed_at IS NOT NULL OR s.user_id<>NEW.actor_id THEN RAISE EXCEPTION 'Caja de abono invalida' USING ERRCODE='23514';END IF;
 END IF;
 SELECT * INTO cust FROM pos_customers WHERE id=NEW.customer_id FOR UPDATE;
 IF NOT FOUND OR cust.user_id<>NEW.actor_id OR NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.actor_id AND role='admin') THEN RAISE EXCEPTION 'Credito no autorizado' USING ERRCODE='42501';END IF;
 SELECT * INTO r FROM pos_receipts WHERE id=NEW.receipt_id;
 IF NOT FOUND OR r.user_id<>NEW.actor_id OR r.customer_id IS DISTINCT FROM NEW.customer_id OR r.credit_cents=0 THEN RAISE EXCEPTION 'Credito incompatible con recibo' USING ERRCODE='23514';END IF;
 due:=wesports.pos_receipt_due(r.id);
 IF NEW.kind='charge' THEN
  IF NOT cust.enabled OR NEW.amount_cents<>r.credit_cents OR wesports.pos_customer_due(cust.id)::numeric+NEW.amount_cents>cust.limit_cents OR EXISTS(SELECT 1 FROM pos_refunds WHERE receipt_id=r.id) THEN RAISE EXCEPTION 'Limite de credito insuficiente' USING ERRCODE='23514';END IF;
 ELSIF NEW.kind='payment' THEN
  IF NEW.amount_cents>due OR EXISTS(SELECT 1 FROM pos_refunds WHERE receipt_id=r.id) OR (NEW.method='cash' AND wesports.pos_cash_expected(s.id)::numeric+NEW.amount_cents>9007199254740991) THEN RAISE EXCEPTION 'Abono incompatible' USING ERRCODE='23514';END IF;
 ELSE
  IF due<>NEW.amount_cents OR NEW.amount_cents<>r.credit_cents OR EXISTS(SELECT 1 FROM pos_credit_entries WHERE receipt_id=r.id AND kind='payment') OR NOT EXISTS(SELECT 1 FROM pos_refunds WHERE receipt_id=r.id AND credit_cents=NEW.amount_cents) THEN RAISE EXCEPTION 'Reverso de credito incompatible' USING ERRCODE='23514';END IF;
 END IF;
 NEW.recorded_at:=clock_timestamp();RETURN NEW;
END $entry$;
DROP TRIGGER IF EXISTS pos_credit_entry_guard ON pos_credit_entries;
CREATE TRIGGER pos_credit_entry_guard BEFORE INSERT ON pos_credit_entries FOR EACH ROW EXECUTE FUNCTION wesports.guard_pos_credit_entry();
CREATE OR REPLACE FUNCTION wesports.check_pos_credit_receipt() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $check$
BEGIN
 IF NEW.customer_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM pos_customers c WHERE c.id=NEW.customer_id AND c.user_id=NEW.user_id) THEN RAISE EXCEPTION 'Cliente incompatible con recibo' USING ERRCODE='23514';END IF;
 IF NEW.credit_cents>0 AND NOT EXISTS(SELECT 1 FROM pos_credit_entries WHERE receipt_id=NEW.id AND kind='charge' AND amount_cents=NEW.credit_cents) THEN RAISE EXCEPTION 'Falta cargo de credito' USING ERRCODE='23514';END IF;
 RETURN NULL;
END $check$;
DROP TRIGGER IF EXISTS pos_credit_receipt_balance ON pos_receipts;
CREATE CONSTRAINT TRIGGER pos_credit_receipt_balance AFTER INSERT ON pos_receipts DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wesports.check_pos_credit_receipt();
CREATE OR REPLACE FUNCTION wesports.guard_pos_refund() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $refund$
DECLARE s pos_cash_sessions%ROWTYPE; r pos_receipts%ROWTYPE;
BEGIN
 SELECT * INTO s FROM pos_cash_sessions WHERE id=NEW.session_id FOR UPDATE;
 IF NOT FOUND OR s.closed_at IS NOT NULL OR s.user_id<>NEW.user_id THEN RAISE EXCEPTION 'Caja de devolucion invalida' USING ERRCODE='23514'; END IF;
 SELECT * INTO r FROM pos_receipts WHERE id=NEW.receipt_id;
 IF NOT FOUND OR r.user_id<>NEW.user_id OR r.total_cents<>NEW.total_cents OR r.cash_received_cents-r.change_cents<>NEW.cash_cents OR r.card_cents<>NEW.card_cents OR r.transfer_cents<>NEW.transfer_cents OR r.credit_cents<>NEW.credit_cents OR NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.user_id AND role IN ('admin','ventas')) THEN
  RAISE EXCEPTION 'Devolucion incompatible con recibo' USING ERRCODE='23514';
 END IF;
 IF NEW.cash_cents>wesports.pos_cash_expected(s.id) THEN RAISE EXCEPTION 'Efectivo insuficiente para devolver' USING ERRCODE='23514'; END IF;
 IF NEW.credit_cents>0 THEN
  PERFORM 1 FROM pos_customers WHERE id=r.customer_id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM pos_credit_entries WHERE receipt_id=r.id AND kind='payment') THEN RAISE EXCEPTION 'Credito con abonos requiere conciliacion de devolucion' USING ERRCODE='23514'; END IF;
 END IF;
 NEW.registered_at:=clock_timestamp();
 RETURN NEW;
END $refund$;

CREATE OR REPLACE FUNCTION wesports.check_pos_refund() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $check$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pos_receipt_lines WHERE receipt_id=NEW.receipt_id)
 OR EXISTS(SELECT 1 FROM pos_receipt_lines l JOIN sales s ON s.id=l.sale_id WHERE l.receipt_id=NEW.receipt_id AND (
 s.status<>'cancelled' OR s.cancelled_by IS DISTINCT FROM NEW.user_id OR NOT EXISTS(
 SELECT 1 FROM inventory_movements m WHERE m.sale_id=s.id AND m.kind='cancel' AND m.inventory_id=s.inventory_id AND m.actor_id=NEW.user_id AND m.after_qty-m.before_qty=s.cantidad AND m.reason='Devolucion POS '||NEW.id::text
 )))
 THEN RAISE EXCEPTION 'Devolucion sin restitucion integral' USING ERRCODE='23514'; END IF;
 IF NEW.credit_cents>0 AND NOT EXISTS(SELECT 1 FROM pos_credit_entries WHERE receipt_id=NEW.receipt_id AND kind='reversal' AND amount_cents=NEW.credit_cents) THEN RAISE EXCEPTION 'Falta reverso de credito' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $check$;

DO $permissions$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT ON pos_customers,pos_credit_entries TO wesports_app;
  REVOKE UPDATE,DELETE,TRUNCATE ON pos_customers,pos_credit_entries FROM wesports_app;
  GRANT UPDATE(name,phone,email,limit_cents,enabled,revision) ON pos_customers TO wesports_app;
 END IF;
END $permissions$;
INSERT INTO schema_version(version) VALUES(21) ON CONFLICT DO NOTHING;
COMMIT;
