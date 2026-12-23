const db=require('../database');
const {row,rows}=require('./common');
const {BusinessError}=require('../errors/business-error');
const MAX_ROWS=500;
// Preparación de la vista unificada; requiere las tablas experimentales de 013.
async function read(orderId,ownerId){
 return db.transaction(async c=>{
  await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await c.query("SET LOCAL statement_timeout = '5000ms'");
  const order=await row('SELECT id,nombre AS "Nombre",cliente AS "Cliente",pedido AS "Pedido",fecha AS "Fecha",operational_state AS state FROM orders WHERE id=$1 AND user_id=$2',[orderId,ownerId],c);
  if(!order)throw new BusinessError(404,'Pedido inexistente.');
  const lines=await rows(`SELECT o.id,o.modelo AS code,o.descripcion AS description,o.talla AS size,o.cantidad::text AS requested,
   o.catalog_product_id AS "catalogProductId",o.catalog_variant_id AS "catalogVariantId",v.id AS "variantId",v.color_label AS color,p.title AS model,p.archived_at IS NOT NULL AS archived,
   i.id AS "stockId",i.cantidad::text AS physical,i.reserved_qty::text AS reserved,(i.cantidad-i.reserved_qty)::text AS available,
   i.stock_revision::text AS revision,coalesce(r.qty,0)::text AS "heldForOrder",
   coalesce((SELECT sum(a.qty) FROM order_item_allocations a WHERE a.item_id=o.id),0)::text AS assigned,
   coalesce((SELECT sum(a.qty) FROM order_item_allocations a WHERE a.item_id=o.id AND a.inventory_id=i.id),0)::text AS "assignedToStock"
   FROM order_items o
   LEFT JOIN product_variants v ON (o.catalog_product_id IS NOT NULL AND v.id=o.catalog_variant_id) OR (o.catalog_product_id IS NULL AND v.sku=o.modelo AND lower(btrim(v.size_label))=lower(btrim(o.talla)))
   LEFT JOIN catalog p ON p.id=coalesce(o.catalog_product_id,v.product_id)
   LEFT JOIN inventory i ON (v.id IS NOT NULL AND i.variant_id=v.id AND i.codigo=v.sku) OR (o.catalog_product_id IS NOT NULL AND o.catalog_variant_id IS NULL AND i.variant_id IS NULL AND i.codigo=p.title)
   LEFT JOIN order_stock_reservations r ON r.order_id=o.order_id AND r.inventory_id=i.id
   WHERE o.order_id=$1 AND o.user_id=$2 ORDER BY o.id LIMIT 501`,[orderId,ownerId],c);
  const holds=await rows(`SELECT r.inventory_id AS "stockId",i.codigo AS code,r.qty::text AS held,
   coalesce((SELECT sum(a.qty) FROM order_item_allocations a WHERE a.order_id=r.order_id AND a.inventory_id=r.inventory_id),0)::text AS assigned,
   i.stock_revision::text AS revision,v.id AS "variantId",v.sku,v.size_label AS size,p.title AS model
   FROM order_stock_reservations r JOIN inventory i ON i.id=r.inventory_id
   LEFT JOIN product_variants v ON v.id=i.variant_id
   LEFT JOIN catalog p ON p.id=v.product_id OR (i.variant_id IS NULL AND p.title=i.codigo)
   WHERE r.order_id=$1 ORDER BY i.codigo,i.id LIMIT 501`,[orderId],c);
  if(lines.length>MAX_ROWS||holds.length>MAX_ROWS)throw new BusinessError(409,'El pedido excede el límite de 500 partidas o reservas.');
  const events=await rows(`SELECT item_id AS "itemId",inventory_id AS "stockId",before_qty::text AS "before",after_qty::text AS "after",occurred_at AS "occurredAt" FROM order_item_allocation_events WHERE order_id=$1 ORDER BY id DESC LIMIT 20`,[orderId],c);
  const reservationEvents=await rows(`SELECT codigo AS code,before_qty::text AS "before",after_qty::text AS "after",occurred_at AS "occurredAt" FROM order_reservation_events WHERE order_id=$1 ORDER BY id DESC LIMIT 20`,[orderId],c);
  const stateEvents=await rows('SELECT before_state AS "before",after_state AS "after",reason,occurred_at AS "occurredAt" FROM order_state_events WHERE order_id=$1 ORDER BY id DESC LIMIT 20',[orderId],c);
  return {order,lines,holds,events,reservationEvents,stateEvents};
 });
}
module.exports={read};
