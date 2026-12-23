-- v2.2.0: ampliar estados, sin reescribir pedidos, inventario ni eventos.
BEGIN;
SET LOCAL search_path TO wesports,pg_catalog;
DO $rc8$ DECLARE r record; n integer:=0;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=13) THEN RAISE EXCEPTION 'Se requiere esquema 13'; END IF;
 IF EXISTS(SELECT 1 FROM schema_version WHERE version>14) THEN RAISE EXCEPTION 'Esquema posterior incompatible'; END IF;
 -- PostgreSQL puede asignar un nombre distinto al CHECK que menciona dos columnas.
 -- Retirar sólo las tres restricciones de dominio de estados, no los otros CHECK.
 FOR r IN SELECT conrelid::regclass AS tbl,conname FROM pg_constraint
   WHERE contype='c' AND conrelid IN ('wesports.orders'::regclass,'wesports.order_state_events'::regclass)
   AND pg_get_constraintdef(oid) LIKE '%draft%' AND pg_get_constraintdef(oid) LIKE '%preparing%' AND pg_get_constraintdef(oid) LIKE '%cancelled%'
 LOOP EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I',r.tbl,r.conname);n:=n+1; END LOOP;
 IF n<>3 THEN RAISE EXCEPTION 'Restricciones de estados no reconocidas: %',n; END IF;
END $rc8$;
ALTER TABLE orders ADD CONSTRAINT orders_operational_state_check CHECK(operational_state IN ('draft','pending','preparing','ready','cancelled'));
ALTER TABLE order_state_events ADD CONSTRAINT order_state_events_before_state_check CHECK(before_state IN ('draft','pending','preparing','ready','cancelled'));
ALTER TABLE order_state_events ADD CONSTRAINT order_state_events_after_state_check CHECK(after_state IN ('draft','pending','preparing','ready','cancelled') AND before_state<>after_state);
CREATE OR REPLACE FUNCTION wesports.guard_order_state() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $rc6$
DECLARE actor text; reason text;
BEGIN
 IF OLD.operational_state='cancelled' THEN
  IF TG_OP='DELETE' OR NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Pedido cancelado: conservar historial' USING ERRCODE='23514'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN
  IF OLD.operational_state IN ('preparing','ready') OR EXISTS(SELECT 1 FROM order_state_events WHERE order_id=OLD.id) THEN RAISE EXCEPTION 'Conservar historial del pedido' USING ERRCODE='23514'; END IF;
  RETURN OLD;
 END IF;
 IF NEW.operational_state=OLD.operational_state THEN
  IF OLD.operational_state IN ('preparing','ready') AND NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Regresa el pedido a pendiente antes de editar' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 actor:=nullif(current_setting('wesports.actor',true),'');reason:=nullif(current_setting('wesports.reason',true),'');
 IF actor IS DISTINCT FROM OLD.user_id OR reason IS NULL THEN RAISE EXCEPTION 'Cambio de estado requiere propietario y motivo' USING ERRCODE='23514'; END IF;
 IF NOT ((OLD.operational_state='draft' AND NEW.operational_state IN ('pending','cancelled')) OR
 (OLD.operational_state='pending' AND NEW.operational_state IN ('draft','preparing','cancelled')) OR
 (OLD.operational_state='preparing' AND NEW.operational_state IN ('pending','ready','cancelled')) OR
 (OLD.operational_state='ready' AND NEW.operational_state IN ('preparing','cancelled'))) THEN
  RAISE EXCEPTION 'Transición de pedido no permitida' USING ERRCODE='23514';
 END IF;
 IF NEW.operational_state IN ('preparing','ready') AND (
 NOT EXISTS(SELECT 1 FROM order_items WHERE order_id=OLD.id) OR
 EXISTS(SELECT 1 FROM order_items i WHERE i.order_id=OLD.id AND i.cantidad<>(SELECT coalesce(sum(qty),0) FROM order_item_allocations WHERE item_id=i.id)) OR
 EXISTS(SELECT 1 FROM order_stock_reservations r WHERE r.order_id=OLD.id AND r.qty<>(SELECT coalesce(sum(qty),0) FROM order_item_allocations WHERE order_id=r.order_id AND inventory_id=r.inventory_id))
 ) THEN RAISE EXCEPTION 'Preparación y entrega requieren cobertura completa y reservas asignadas' USING ERRCODE='23514'; END IF;
 IF NEW.operational_state IN ('draft','cancelled') AND EXISTS(SELECT 1 FROM order_stock_reservations WHERE order_id=OLD.id) THEN RAISE EXCEPTION 'El pedido conserva reservas activas' USING ERRCODE='23514'; END IF;
 INSERT INTO order_state_events(order_id,actor_id,before_state,after_state,reason) VALUES(OLD.id,actor,OLD.operational_state,NEW.operational_state,reason);
 RETURN NEW;
END $rc6$;
CREATE OR REPLACE FUNCTION wesports.guard_order_mutable() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $rc6$
DECLARE oid entity_id; state text;
BEGIN
 IF TG_OP='DELETE' THEN oid:=OLD.order_id; ELSE oid:=NEW.order_id; END IF;
 IF TG_OP='UPDATE' AND NEW.order_id IS DISTINCT FROM OLD.order_id THEN RAISE EXCEPTION 'No se cambia pedido de una partida o reserva' USING ERRCODE='23514'; END IF;
 SELECT operational_state INTO state FROM orders WHERE id=oid FOR UPDATE;
 IF state IN ('cancelled','preparing','ready') OR (state='draft' AND TG_TABLE_NAME<>'order_items') THEN RAISE EXCEPTION 'El estado del pedido no permite esta operación' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $rc6$;
INSERT INTO schema_version(version) VALUES(14) ON CONFLICT DO NOTHING;
COMMIT;
