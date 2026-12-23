-- RC6: migración aditiva de esquema 12 a 13. Candidato; ejecutar sólo tras respaldo y CI aprobado.
-- No cambia saldos ni asigna históricos.
BEGIN;
SET LOCAL search_path TO wesports,pg_catalog;
DO $rc6$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=12) THEN RAISE EXCEPTION 'Se requiere esquema 12'; END IF;
END $rc6$;
-- Identidad explícita sólo para nuevas partidas; no inferir referencias históricas.
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS catalog_product_id entity_id REFERENCES catalog(id) ON DELETE RESTRICT;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS catalog_variant_id entity_id REFERENCES product_variants(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS order_items_catalog_variant_idx ON order_items(catalog_variant_id);
CREATE OR REPLACE FUNCTION wesports.guard_order_item_catalog() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $rc6$
DECLARE model_code text; actual_sku text; actual_size text; parent_id entity_id;
BEGIN
 IF TG_OP='UPDATE' AND OLD.catalog_product_id IS NOT NULL THEN
  IF NEW.catalog_product_id IS DISTINCT FROM OLD.catalog_product_id OR NEW.catalog_variant_id IS DISTINCT FROM OLD.catalog_variant_id OR NEW.modelo<>OLD.modelo OR NEW.talla<>OLD.talla THEN
   RAISE EXCEPTION 'La identidad de la partida es inmutable; sustituir explícitamente' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
 END IF;
 IF NEW.catalog_product_id IS NULL THEN
  IF NEW.catalog_variant_id IS NOT NULL THEN RAISE EXCEPTION 'Falta producto de catálogo' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 SELECT title INTO model_code FROM catalog WHERE id=NEW.catalog_product_id;
 IF NEW.catalog_variant_id IS NULL THEN
  IF model_code IS NULL OR NEW.modelo<>model_code OR NEW.talla<>'Sin talla' OR EXISTS(SELECT 1 FROM product_variants WHERE product_id=NEW.catalog_product_id) THEN
   RAISE EXCEPTION 'Selecciona una variante del catálogo' USING ERRCODE='23514';
  END IF;
 ELSE
  SELECT product_id,sku,coalesce(size_label,'Sin talla') INTO parent_id,actual_sku,actual_size FROM product_variants WHERE id=NEW.catalog_variant_id;
  IF parent_id IS DISTINCT FROM NEW.catalog_product_id OR actual_sku IS DISTINCT FROM NEW.modelo OR actual_size IS DISTINCT FROM NEW.talla THEN
   RAISE EXCEPTION 'Identidad de catálogo no coincide' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $rc6$;
DROP TRIGGER IF EXISTS guard_order_item_catalog ON order_items;
CREATE TRIGGER guard_order_item_catalog BEFORE INSERT OR UPDATE ON order_items FOR EACH ROW EXECUTE FUNCTION wesports.guard_order_item_catalog();
CREATE OR REPLACE FUNCTION wesports.guard_order_variant_identity() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $rc6$
BEGIN
 IF (NEW.product_id IS DISTINCT FROM OLD.product_id OR NEW.sku IS DISTINCT FROM OLD.sku OR NEW.size_label IS DISTINCT FROM OLD.size_label OR NEW.color_label IS DISTINCT FROM OLD.color_label)
 AND EXISTS(SELECT 1 FROM order_items WHERE catalog_variant_id=OLD.id) THEN
  RAISE EXCEPTION 'Variante vinculada a partidas; conservar identidad' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $rc6$;
DROP TRIGGER IF EXISTS guard_order_variant_identity ON product_variants;
CREATE TRIGGER guard_order_variant_identity BEFORE UPDATE ON product_variants FOR EACH ROW EXECUTE FUNCTION wesports.guard_order_variant_identity();
CREATE UNIQUE INDEX IF NOT EXISTS order_items_id_order_idx ON order_items(id,order_id);
CREATE TABLE IF NOT EXISTS order_item_allocations(
 item_id entity_id NOT NULL,
 order_id entity_id NOT NULL,
 inventory_id entity_id NOT NULL,
 qty bigint NOT NULL CHECK(qty BETWEEN 1 AND 9007199254740991),
 PRIMARY KEY(item_id,inventory_id),
 FOREIGN KEY(item_id,order_id) REFERENCES order_items(id,order_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,inventory_id) REFERENCES order_stock_reservations(order_id,inventory_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS order_item_allocations_reservation_idx ON order_item_allocations(order_id,inventory_id);
CREATE TABLE IF NOT EXISTS order_item_allocation_events(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 item_id entity_id NOT NULL,order_id entity_id NOT NULL,inventory_id entity_id NOT NULL,
 actor_id entity_id NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 before_qty bigint NOT NULL CHECK(before_qty BETWEEN 0 AND 9007199254740991),
 after_qty bigint NOT NULL CHECK(after_qty BETWEEN 0 AND 9007199254740991 AND before_qty<>after_qty),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS allocation_events_order_idx ON order_item_allocation_events(order_id,id DESC);
CREATE OR REPLACE FUNCTION wesports.guard_item_allocation() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $rc6$
DECLARE target_order entity_id; target_item entity_id; target_stock entity_id; actor text; owner entity_id; requested bigint; held bigint; prior bigint; desired bigint; item_code text; item_size text; stock_code text; variant_code text; variant_size text; item_product entity_id; item_variant entity_id; stock_variant entity_id; stock_product entity_id;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.item_id<>OLD.item_id OR NEW.order_id<>OLD.order_id OR NEW.inventory_id<>OLD.inventory_id) THEN
  RAISE EXCEPTION 'No se cambia identidad de asignación' USING ERRCODE='23514';
 END IF;
 IF TG_OP='DELETE' THEN target_order:=OLD.order_id;target_item:=OLD.item_id;target_stock:=OLD.inventory_id;desired:=0;
 ELSE target_order:=NEW.order_id;target_item:=NEW.item_id;target_stock:=NEW.inventory_id;desired:=NEW.qty; END IF;
 IF TG_OP='INSERT' THEN prior:=0; ELSE prior:=OLD.qty; END IF;
 SELECT user_id INTO owner FROM orders WHERE id=target_order FOR UPDATE;
 actor:=nullif(current_setting('wesports.actor',true),'');
 IF owner IS NULL OR actor IS NULL OR actor<>owner THEN RAISE EXCEPTION 'Asignación requiere propietario' USING ERRCODE='23514'; END IF;
 SELECT cantidad,modelo,talla,catalog_product_id,catalog_variant_id INTO requested,item_code,item_size,item_product,item_variant FROM order_items WHERE id=target_item AND order_id=target_order FOR UPDATE;
 SELECT qty INTO held FROM order_stock_reservations WHERE order_id=target_order AND inventory_id=target_stock FOR UPDATE;
 IF requested IS NULL OR held IS NULL THEN RAISE EXCEPTION 'Referencia de asignación inexistente' USING ERRCODE='23514'; END IF;
 IF desired>prior THEN
  SELECT i.codigo,i.variant_id,v.sku,v.size_label,p.id INTO stock_code,stock_variant,variant_code,variant_size,stock_product
   FROM inventory i LEFT JOIN product_variants v ON v.id=i.variant_id
   LEFT JOIN catalog p ON p.id=v.product_id OR (i.variant_id IS NULL AND p.title=i.codigo) WHERE i.id=target_stock;
  IF item_product IS NOT NULL THEN
   IF item_product IS DISTINCT FROM stock_product OR item_variant IS DISTINCT FROM stock_variant OR item_code IS DISTINCT FROM stock_code THEN
    RAISE EXCEPTION 'SKU no corresponde a la partida' USING ERRCODE='23514';
   END IF;
  ELSIF variant_code IS NULL OR variant_size IS NULL OR stock_code<>variant_code OR item_code<>variant_code OR lower(btrim(item_size))<>lower(btrim(variant_size)) THEN
   RAISE EXCEPTION 'SKU y talla no verificables' USING ERRCODE='23514';
  END IF;
 END IF;
 IF desired+(SELECT coalesce(sum(qty),0) FROM order_item_allocations WHERE item_id=target_item AND inventory_id<>target_stock)>requested OR
    desired+(SELECT coalesce(sum(qty),0) FROM order_item_allocations WHERE order_id=target_order AND inventory_id=target_stock AND item_id<>target_item)>held THEN
  RAISE EXCEPTION 'Asignación excede partida o reserva existente' USING ERRCODE='23514';
 END IF;
 IF desired<>prior THEN INSERT INTO order_item_allocation_events(item_id,order_id,inventory_id,actor_id,before_qty,after_qty) VALUES(target_item,target_order,target_stock,actor,prior,desired); END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $rc6$;
DROP TRIGGER IF EXISTS guard_item_allocation ON order_item_allocations;
CREATE TRIGGER guard_item_allocation BEFORE INSERT OR UPDATE OR DELETE ON order_item_allocations FOR EACH ROW EXECUTE FUNCTION wesports.guard_item_allocation();
CREATE OR REPLACE FUNCTION wesports.guard_allocated_reservation() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $rc6$
BEGIN
 IF NEW.qty<(SELECT coalesce(sum(qty),0) FROM order_item_allocations WHERE order_id=OLD.order_id AND inventory_id=OLD.inventory_id) THEN RAISE EXCEPTION 'Libera asignaciones antes de reducir reserva' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $rc6$;
DROP TRIGGER IF EXISTS guard_allocated_reservation ON order_stock_reservations;
CREATE TRIGGER guard_allocated_reservation BEFORE UPDATE OF qty ON order_stock_reservations FOR EACH ROW EXECUTE FUNCTION wesports.guard_allocated_reservation();
CREATE OR REPLACE FUNCTION wesports.guard_allocated_item() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $rc6$
DECLARE allocated numeric;
BEGIN
 SELECT coalesce(sum(qty),0) INTO allocated FROM order_item_allocations WHERE item_id=OLD.id;
 IF allocated>0 AND (NEW.cantidad<allocated OR NEW.modelo<>OLD.modelo OR NEW.talla<>OLD.talla OR NEW.order_id<>OLD.order_id OR NEW.user_id<>OLD.user_id) THEN RAISE EXCEPTION 'Libera asignaciones antes de modificar la partida' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $rc6$;
DROP TRIGGER IF EXISTS guard_allocated_item ON order_items;
CREATE TRIGGER guard_allocated_item BEFORE UPDATE ON order_items FOR EACH ROW EXECUTE FUNCTION wesports.guard_allocated_item();
-- Los pedidos existentes siguen pendientes; no inferir preparación ni venta.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS operational_state text NOT NULL DEFAULT 'pending' CHECK(operational_state IN ('draft','pending','preparing','cancelled'));
CREATE TABLE IF NOT EXISTS order_state_events(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id entity_id NOT NULL,
 actor_id entity_id NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 before_state text NOT NULL CHECK(before_state IN ('draft','pending','preparing','cancelled')),
 after_state text NOT NULL CHECK(after_state IN ('draft','pending','preparing','cancelled') AND before_state<>after_state),
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 500),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS order_state_events_order_idx ON order_state_events(order_id,id DESC);
CREATE OR REPLACE FUNCTION wesports.guard_order_state() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $rc6$
DECLARE actor text; reason text;
BEGIN
 IF OLD.operational_state='cancelled' THEN
  IF TG_OP='DELETE' OR NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Pedido cancelado: conservar historial' USING ERRCODE='23514'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN
  IF OLD.operational_state='preparing' OR EXISTS(SELECT 1 FROM order_state_events WHERE order_id=OLD.id) THEN RAISE EXCEPTION 'Conservar historial del pedido' USING ERRCODE='23514'; END IF;
  RETURN OLD;
 END IF;
 IF NEW.operational_state=OLD.operational_state THEN
  IF OLD.operational_state='preparing' AND NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Regresa el pedido a pendiente antes de editar' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 actor:=nullif(current_setting('wesports.actor',true),'');reason:=nullif(current_setting('wesports.reason',true),'');
 IF actor IS DISTINCT FROM OLD.user_id OR reason IS NULL THEN RAISE EXCEPTION 'Cambio de estado requiere propietario y motivo' USING ERRCODE='23514'; END IF;
 IF NOT ((OLD.operational_state='draft' AND NEW.operational_state IN ('pending','cancelled')) OR
 (OLD.operational_state='pending' AND NEW.operational_state IN ('draft','preparing','cancelled')) OR
 (OLD.operational_state='preparing' AND NEW.operational_state IN ('pending','cancelled'))) THEN
  RAISE EXCEPTION 'Transición de pedido no permitida' USING ERRCODE='23514';
 END IF;
 IF NEW.operational_state='preparing' AND (
 NOT EXISTS(SELECT 1 FROM order_items WHERE order_id=OLD.id) OR
 EXISTS(SELECT 1 FROM order_items i WHERE i.order_id=OLD.id AND i.cantidad<>(SELECT coalesce(sum(qty),0) FROM order_item_allocations WHERE item_id=i.id)) OR
 EXISTS(SELECT 1 FROM order_stock_reservations r WHERE r.order_id=OLD.id AND r.qty<>(SELECT coalesce(sum(qty),0) FROM order_item_allocations WHERE order_id=r.order_id AND inventory_id=r.inventory_id))
 ) THEN RAISE EXCEPTION 'Preparación requiere cobertura completa y conciliación' USING ERRCODE='23514'; END IF;
 IF NEW.operational_state IN ('draft','cancelled') AND EXISTS(SELECT 1 FROM order_stock_reservations WHERE order_id=OLD.id) THEN RAISE EXCEPTION 'El pedido conserva reservas activas' USING ERRCODE='23514'; END IF;
 INSERT INTO order_state_events(order_id,actor_id,before_state,after_state,reason) VALUES(OLD.id,actor,OLD.operational_state,NEW.operational_state,reason);
 RETURN NEW;
END $rc6$;
DROP TRIGGER IF EXISTS guard_order_state ON orders;
CREATE TRIGGER guard_order_state BEFORE UPDATE OR DELETE ON orders FOR EACH ROW EXECUTE FUNCTION wesports.guard_order_state();
-- Barrera para escritores heredados; preparación se revierte a pendiente antes de editar.
CREATE OR REPLACE FUNCTION wesports.guard_order_mutable() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $rc6$
DECLARE oid entity_id; state text;
BEGIN
 IF TG_OP='DELETE' THEN oid:=OLD.order_id; ELSE oid:=NEW.order_id; END IF;
 IF TG_OP='UPDATE' AND NEW.order_id IS DISTINCT FROM OLD.order_id THEN RAISE EXCEPTION 'No se cambia pedido de una partida o reserva' USING ERRCODE='23514'; END IF;
 SELECT operational_state INTO state FROM orders WHERE id=oid FOR UPDATE;
 IF state IN ('cancelled','preparing') OR (state='draft' AND TG_TABLE_NAME<>'order_items') THEN RAISE EXCEPTION 'El estado del pedido no permite esta operación' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $rc6$;
DROP TRIGGER IF EXISTS guard_order_mutable ON order_items;
CREATE TRIGGER guard_order_mutable BEFORE INSERT OR UPDATE OR DELETE ON order_items FOR EACH ROW EXECUTE FUNCTION wesports.guard_order_mutable();
DROP TRIGGER IF EXISTS guard_order_mutable ON order_stock_reservations;
CREATE TRIGGER guard_order_mutable BEFORE INSERT OR UPDATE OR DELETE ON order_stock_reservations FOR EACH ROW EXECUTE FUNCTION wesports.guard_order_mutable();
DROP TRIGGER IF EXISTS guard_order_mutable ON order_item_allocations;
CREATE TRIGGER guard_order_mutable BEFORE INSERT OR UPDATE OR DELETE ON order_item_allocations FOR EACH ROW EXECUTE FUNCTION wesports.guard_order_mutable();
DO $rc6$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='wesports_app') THEN
  GRANT SELECT,INSERT,UPDATE,DELETE ON order_item_allocations TO wesports_app;
  GRANT SELECT,INSERT ON order_item_allocation_events,order_state_events TO wesports_app;
  GRANT USAGE ON SEQUENCE order_item_allocation_events_id_seq,order_state_events_id_seq TO wesports_app;
 END IF;
END $rc6$;
INSERT INTO schema_version(version) VALUES(13) ON CONFLICT DO NOTHING;
COMMIT;
