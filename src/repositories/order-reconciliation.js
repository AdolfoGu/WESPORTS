const db=require('../database');
const {row,rows}=require('./common');
const {BusinessError}=require('../errors/business-error');
const MAX_ROWS=500;
// Diagnóstico por pedido propio: una única instantánea consistente y sin escrituras.
async function read(orderId,ownerId){
 return db.transaction(async c=>{
  await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await c.query("SET LOCAL statement_timeout = '5000ms'");
  const order=await row('SELECT id FROM orders WHERE id=$1 AND user_id=$2',[orderId,ownerId],c);
  if(!order)throw new BusinessError(404,'Pedido inexistente.');
  const items=await rows('SELECT id,modelo AS code,talla AS size,cantidad::text AS requested FROM order_items WHERE order_id=$1 AND user_id=$2 ORDER BY id LIMIT 501',[orderId,ownerId],c);
  const reservations=await rows(`SELECT r.inventory_id AS "stockId",r.qty::text AS quantity,i.codigo AS code,
   v.id AS "variantId",v.sku AS sku,v.size_label AS size,p.title AS model,p.archived_at IS NOT NULL AS archived
   FROM order_stock_reservations r JOIN inventory i ON i.id=r.inventory_id
   LEFT JOIN product_variants v ON v.id=i.variant_id
   LEFT JOIN catalog p ON p.id=v.product_id OR (i.variant_id IS NULL AND p.title=i.codigo)
   WHERE r.order_id=$1 ORDER BY i.codigo,i.id LIMIT 501`,[orderId],c);
  if(items.length>MAX_ROWS||reservations.length>MAX_ROWS)throw new BusinessError(409,'El pedido excede 500 partidas o reservas. Requiere diagnóstico ampliado antes de conciliar.');
  return {orderId,items,reservations};
 });
}
module.exports={read};
