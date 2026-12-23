BEGIN;
SET LOCAL search_path TO wesports, pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM schema_version WHERE version=3) THEN RAISE EXCEPTION 'Se requiere esquema v3'; END IF;
END $$;
ALTER TABLE inventory ADD COLUMN IF NOT EXISTS min_stock bigint NOT NULL DEFAULT 5 CHECK(min_stock BETWEEN 0 AND 9007199254740991);
ALTER TABLE inventory ADD COLUMN IF NOT EXISTS price_cents integer CHECK(price_cents BETWEEN 0 AND 999999999);
ALTER TABLE inventory ADD COLUMN IF NOT EXISTS cost_cents integer CHECK(cost_cents BETWEEN 0 AND 999999999);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS price_cents integer CHECK(price_cents BETWEEN 0 AND 999999999);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS cost_cents integer CHECK(cost_cents BETWEEN 0 AND 999999999);
CREATE TABLE IF NOT EXISTS inventory_movements (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 inventory_id entity_id NOT NULL, codigo text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('baseline','initial','adjustment','sale','cancel','deletion')),
 before_qty bigint NOT NULL CHECK(before_qty BETWEEN 0 AND 9007199254740991),
 after_qty bigint NOT NULL CHECK(after_qty BETWEEN 0 AND 9007199254740991),
 actor_id entity_id REFERENCES users(id) ON DELETE RESTRICT,
 sale_id entity_id, reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 500),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS inventory_movements_stock_idx ON inventory_movements(inventory_id,id DESC);
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM schema_version WHERE version=4) THEN
  INSERT INTO inventory_movements(inventory_id,codigo,kind,before_qty,after_qty,reason)
   SELECT id,codigo,'baseline',cantidad,cantidad,'Saldo al incorporar historial; no es un movimiento anterior' FROM inventory;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION wesports.record_inventory_movement() RETURNS trigger LANGUAGE plpgsql
SET search_path=wesports,pg_catalog AS $$
DECLARE actor text:=nullif(current_setting('wesports.actor',true),'');
 kind_value text:=nullif(current_setting('wesports.movement',true),'');
 reason_value text:=nullif(current_setting('wesports.reason',true),'');
 sale_value text:=nullif(current_setting('wesports.sale_id',true),'');
BEGIN
 IF TG_OP='INSERT' THEN
  INSERT INTO inventory_movements(inventory_id,codigo,kind,before_qty,after_qty,actor_id,reason)
   VALUES(NEW.id,NEW.codigo,'initial',0,NEW.cantidad,actor,COALESCE(reason_value,'Registro inicial'));
 ELSIF TG_OP='DELETE' THEN
  INSERT INTO inventory_movements(inventory_id,codigo,kind,before_qty,after_qty,actor_id,reason)
   VALUES(OLD.id,OLD.codigo,'deletion',OLD.cantidad,0,actor,COALESCE(reason_value,'Eliminación del registro'));
 ELSIF NEW.cantidad IS DISTINCT FROM OLD.cantidad THEN
  INSERT INTO inventory_movements(inventory_id,codigo,kind,before_qty,after_qty,actor_id,sale_id,reason)
   VALUES(NEW.id,NEW.codigo,CASE WHEN kind_value IN ('sale','cancel') THEN kind_value ELSE 'adjustment' END,OLD.cantidad,NEW.cantidad,actor,sale_value,COALESCE(reason_value,'Ajuste de existencias'));
 END IF;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS inventory_movement ON inventory;
CREATE TRIGGER inventory_movement AFTER INSERT OR UPDATE OR DELETE ON inventory FOR EACH ROW EXECUTE FUNCTION wesports.record_inventory_movement();
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT ON inventory_movements TO wesports_app;
  GRANT USAGE ON SEQUENCE inventory_movements_id_seq TO wesports_app;
 END IF;
END $$;
INSERT INTO schema_version(version) VALUES(4) ON CONFLICT DO NOTHING;
COMMIT;
