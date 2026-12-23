BEGIN;
SET LOCAL search_path TO wesports,pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=10) THEN RAISE EXCEPTION 'Se requiere esquema 10'; END IF;
END $$;
ALTER TABLE inventory ADD COLUMN IF NOT EXISTS reserved_qty bigint NOT NULL DEFAULT 0 CHECK(reserved_qty>=0 AND reserved_qty<=cantidad);
CREATE TABLE IF NOT EXISTS inventory_reservation_events(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 inventory_id entity_id NOT NULL,codigo text NOT NULL,
 before_qty bigint NOT NULL CHECK(before_qty BETWEEN 0 AND 9007199254740991),
 after_qty bigint NOT NULL CHECK(after_qty BETWEEN 0 AND 9007199254740991 AND after_qty<>before_qty),
 actor_id entity_id NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS reservation_events_stock_idx ON inventory_reservation_events(inventory_id,id DESC);
CREATE OR REPLACE FUNCTION wesports.guard_stock_reservation() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $$
DECLARE actor text:=nullif(current_setting('wesports.actor',true),'');
 reason_value text:=nullif(current_setting('wesports.reason',true),'');
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.reserved_qty>0 THEN RAISE EXCEPTION 'Libera las reservas antes de eliminar' USING ERRCODE='23514'; END IF;
  RETURN OLD;
 ELSIF TG_OP='INSERT' THEN
  IF NEW.reserved_qty<>0 THEN RAISE EXCEPTION 'Alta con reserva no admitida' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF OLD.codigo<>NEW.codigo AND OLD.reserved_qty>0 THEN RAISE EXCEPTION 'Libera las reservas antes de cambiar código' USING ERRCODE='23514'; END IF;
 IF NEW.reserved_qty IS DISTINCT FROM OLD.reserved_qty THEN
  IF actor IS NULL OR reason_value IS NULL OR NEW.stock_revision<=OLD.stock_revision THEN RAISE EXCEPTION 'Reserva requiere actor, motivo y revisión' USING ERRCODE='23514'; END IF;
  INSERT INTO inventory_reservation_events(inventory_id,codigo,before_qty,after_qty,actor_id,reason)
  VALUES(NEW.id,NEW.codigo,OLD.reserved_qty,NEW.reserved_qty,actor,reason_value);
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS inventory_reservation_guard ON inventory;
CREATE TRIGGER inventory_reservation_guard BEFORE INSERT OR UPDATE OR DELETE ON inventory FOR EACH ROW EXECUTE FUNCTION wesports.guard_stock_reservation();
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT ON inventory_reservation_events TO wesports_app;
  GRANT USAGE ON SEQUENCE inventory_reservation_events_id_seq TO wesports_app;
 END IF;
END $$;
INSERT INTO schema_version(version) VALUES(11) ON CONFLICT DO NOTHING;
COMMIT;
