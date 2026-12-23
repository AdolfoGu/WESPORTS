-- RC4: migración aditiva. Ejecutar como propietario después de respaldar el esquema 11.
BEGIN;
SET LOCAL search_path TO wesports,pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=11) THEN RAISE EXCEPTION 'Se requiere esquema 11'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS order_stock_reservations(
 order_id entity_id NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
 inventory_id entity_id NOT NULL REFERENCES inventory(id) ON DELETE RESTRICT,
 qty bigint NOT NULL CHECK(qty BETWEEN 1 AND 9007199254740991),
 PRIMARY KEY(order_id,inventory_id)
);
CREATE INDEX IF NOT EXISTS order_stock_reservations_stock_idx ON order_stock_reservations(inventory_id);
CREATE TABLE IF NOT EXISTS order_reservation_events(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 order_id entity_id NOT NULL, inventory_id entity_id NOT NULL,
 codigo text NOT NULL, actor_id entity_id NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 before_qty bigint NOT NULL CHECK(before_qty BETWEEN 0 AND 9007199254740991),
 after_qty bigint NOT NULL CHECK(after_qty BETWEEN 0 AND 9007199254740991 AND after_qty<>before_qty),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS order_reservation_events_pair_idx ON order_reservation_events(order_id,inventory_id,id DESC);
-- El total existente incluye las reservas manuales y las vinculadas.
-- No es posible liberar reservas de pedidos mediante un ajuste manual.
CREATE OR REPLACE FUNCTION wesports.guard_linked_reservation_floor() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $$
BEGIN
 IF NEW.reserved_qty < (SELECT coalesce(sum(qty),0) FROM order_stock_reservations WHERE inventory_id=NEW.id) THEN
  RAISE EXCEPTION 'El total reservado no puede ser menor a las reservas de pedidos' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS inventory_linked_reservation_floor ON inventory;
CREATE TRIGGER inventory_linked_reservation_floor BEFORE UPDATE OF reserved_qty ON inventory FOR EACH ROW EXECUTE FUNCTION wesports.guard_linked_reservation_floor();
-- El ajuste del agregado y su auditoría son parte de la misma transacción.
CREATE OR REPLACE FUNCTION wesports.adjust_linked_reservation() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $$
DECLARE stock_id entity_id; order_ref entity_id; delta bigint; old_qty bigint; new_qty bigint; owner_id entity_id; actor text; stock_code text;
BEGIN
 IF TG_OP='INSERT' THEN stock_id:=NEW.inventory_id; order_ref:=NEW.order_id; old_qty:=0; new_qty:=NEW.qty;
 ELSIF TG_OP='DELETE' THEN stock_id:=OLD.inventory_id; order_ref:=OLD.order_id; old_qty:=OLD.qty; new_qty:=0;
 ELSE
  IF NEW.order_id<>OLD.order_id OR NEW.inventory_id<>OLD.inventory_id THEN
   RAISE EXCEPTION 'No se puede cambiar la identidad de una reserva' USING ERRCODE='23514';
  END IF;
  stock_id:=NEW.inventory_id; order_ref:=NEW.order_id; old_qty:=OLD.qty; new_qty:=NEW.qty;
 END IF;
 delta:=new_qty-old_qty;
 actor:=nullif(current_setting('wesports.actor',true),'');
 SELECT user_id INTO owner_id FROM orders WHERE id=order_ref;
 IF actor IS NULL OR owner_id IS NULL OR actor<>owner_id THEN RAISE EXCEPTION 'La reserva requiere al propietario del pedido' USING ERRCODE='23514'; END IF;
 IF delta<>0 THEN
  UPDATE inventory SET reserved_qty=reserved_qty+delta,stock_revision=stock_revision+1
   WHERE id=stock_id AND stock_revision<9007199254740991
     AND reserved_qty+delta BETWEEN 0 AND cantidad RETURNING codigo INTO stock_code;
  IF NOT FOUND THEN RAISE EXCEPTION 'Saldo disponible o revisión insuficiente' USING ERRCODE='23514'; END IF;
  INSERT INTO order_reservation_events(order_id,inventory_id,codigo,actor_id,before_qty,after_qty) VALUES(order_ref,stock_id,stock_code,actor,old_qty,new_qty);
 END IF;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS order_stock_reservation_adjust ON order_stock_reservations;
CREATE TRIGGER order_stock_reservation_adjust AFTER INSERT OR UPDATE OR DELETE ON order_stock_reservations FOR EACH ROW EXECUTE FUNCTION wesports.adjust_linked_reservation();
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT,UPDATE,DELETE ON order_stock_reservations TO wesports_app;
  GRANT SELECT,INSERT ON order_reservation_events TO wesports_app;
  GRANT USAGE ON SEQUENCE order_reservation_events_id_seq TO wesports_app;
 END IF;
END $$;
INSERT INTO schema_version(version) VALUES(12) ON CONFLICT DO NOTHING;
COMMIT;
