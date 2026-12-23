const db=require('../database');
const {row,rows,newId}=require('../repositories/common');
const {lockIdentity}=require('../repositories/product-identity');
const {lockOrder}=require('../repositories/order-reservations');
const {can}=require('../permissions');
const {id,quantity}=require('../validators/quantity');
const {BusinessError}=require('../errors/business-error');
const {text}=require('../validators/business');
function authorize(user,orderId){if(!can(user,'orders:write'))throw new BusinessError(403,'Sin permiso para administrar pedidos.');id(user.id);id(orderId);}
async function search(user,orderId,raw){
 authorize(user,orderId);
 if(typeof raw!=='string'||raw.length>100)throw new BusinessError(400,'Búsqueda inválida.');
 return db.transaction(async c=>{
  await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await c.query("SET LOCAL statement_timeout = '5000ms'");
  if(!await row('SELECT id FROM orders WHERE id=$1 AND user_id=$2',[orderId,user.id],c))throw new BusinessError(404,'Pedido inexistente.');
  const q=raw.trim();if(!q)return [];
  return rows(`SELECT p.id AS "productId",v.id AS "variantId",p.title AS model,coalesce(v.sku,p.title) AS code,
   coalesce(p.product_name,p.title) AS name,p.description,coalesce(v.size_label,'Sin talla') AS size,v.color_label AS color,
   i.id AS "stockId",coalesce(i.cantidad-i.reserved_qty,0)::text AS available
   FROM catalog p LEFT JOIN product_variants v ON v.product_id=p.id
   LEFT JOIN inventory i ON (v.id IS NOT NULL AND i.variant_id=v.id AND i.codigo=v.sku) OR (v.id IS NULL AND i.variant_id IS NULL AND i.codigo=p.title)
   WHERE p.archived_at IS NULL AND strpos(lower(concat_ws(' ',p.title,p.product_name,p.description,v.sku,v.size_label,v.color_label,v.barcode)),lower($1::text))>0
   ORDER BY p.title,v.sku,p.id LIMIT 25`,[q],c);
 });
}
async function add(user,{orderId,productId,variantId,amount,description}){
 authorize(user,orderId);id(productId);if(variantId!==''&&variantId!==null&&variantId!==undefined)id(variantId);
 const requested=quantity(amount),chosen=variantId||null;
 return db.transaction(async c=>{
  await lockIdentity(c);
  if(!await lockOrder(c,orderId,user.id))throw new BusinessError(404,'Pedido inexistente.');
  const p=await row('SELECT id,title,description,archived_at FROM catalog WHERE id=$1 FOR SHARE',[productId],c);
  if(!p||p.archived_at)throw new BusinessError(409,'Producto no disponible en catálogo.');
  const variant=chosen?await row('SELECT id,sku,size_label FROM product_variants WHERE id=$1 AND product_id=$2 FOR SHARE',[chosen,productId],c):null;
  if(chosen&&!variant)throw new BusinessError(409,'Variante no corresponde al producto.');
  if(!chosen&&await row('SELECT id FROM product_variants WHERE product_id=$1 LIMIT 1',[productId],c))throw new BusinessError(409,'Selecciona una variante real.');
  const note=description===undefined||description===''?p.description:text(description,500);
  return row('INSERT INTO order_items(id,modelo,descripcion,talla,cantidad,user_id,order_id,catalog_product_id,catalog_variant_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,modelo,talla,cantidad',[newId(),variant?.sku??p.title,note,variant?.size_label??'Sin talla',requested,user.id,orderId,p.id,variant?.id??null],c);
 });
}
module.exports={search,add};
