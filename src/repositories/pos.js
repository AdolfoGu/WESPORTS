const db=require('../database');
const {rows}=require('./common');
const promotions=require('./pos-promotions');
const quantity=require('./pos-quantity-rules');
// Sólo modelos simples o SKU exactos, activos y vinculados. No exponer costos.
const fields=`i.id,i.codigo AS code,i.descripcion AS description,p.title AS model,
 coalesce(p.product_name,p.title) AS name,v.size_label AS size,v.color_label AS color,v.barcode,
 i.cantidad-i.reserved_qty AS available,i.price_cents AS "priceCents",i.stock_revision AS revision,
 (p.id IS NOT NULL AND p.archived_at IS NULL AND
 ((i.variant_id IS NOT NULL AND v.id IS NOT NULL AND v.sku=i.codigo)
 OR (i.variant_id IS NULL AND NOT EXISTS(SELECT 1 FROM product_variants x WHERE x.product_id=p.id)))) AS eligible`;
const from=` FROM inventory i LEFT JOIN product_variants v ON v.id=i.variant_id
 LEFT JOIN catalog p ON p.id=v.product_id OR (i.variant_id IS NULL AND p.title=i.codigo)`;
const promotionFields=',p.id::text AS "promotionModel",v.id::text AS "promotionSku",b.promotion_identity::text AS "promotionBrand",g.promotion_identity::text AS "promotionCategory"';
const promotionJoins=' LEFT JOIN product_brands b ON b.name=p.brand LEFT JOIN product_categories g ON g.name=p.category';
async function read(q,ids,userId=null){
 return db.transaction(async conn=>{
  await conn.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await conn.query("SET LOCAL statement_timeout = '5000ms'");
  const advanced=await quantity.ready(conn),enabled=advanced||await promotions.ready(conn);
  const cashRequired=advanced&&await require('../services/pos-cash').ready(conn);
  const cashSession=cashRequired&&userId?(await rows('SELECT id FROM pos_cash_sessions WHERE user_id=$1 AND closed_at IS NULL',[userId],conn))[0]?.id??null:null;
  const cart=ids.length?await rows('SELECT '+fields+(enabled?promotionFields:'')+from+(enabled?promotionJoins:'')+' WHERE i.id::text=ANY($1::text[])', [ids],conn):[];
  const results=await rows('SELECT * FROM (SELECT '+fields+from+`) s WHERE eligible AND
  ($1::text='' OR strpos(lower(concat_ws(' ',code,description,model,name,size,color,barcode)),lower($1::text))>0)
  ORDER BY (available>0 AND "priceCents" IS NOT NULL) DESC,code,id LIMIT 31`,[q],conn);
  return {cart,results:results.slice(0,30),more:results.length>30,promotions:enabled?await (advanced?quantity:promotions).current(conn):null,advanced,cashRequired,cashSession,quotedAt:Date.now()};
 });
}
const readLocked=(c,stockId,enabled=false)=>rows('SELECT '+fields+(enabled?promotionFields:'')+from+(enabled?promotionJoins:'')+' WHERE i.id=$1',[stockId],c).then(r=>r[0]??null);
// Resolver identidades antes de filtrar disponibilidad: una coincidencia sin stock
// no puede ocultar una colisión con otro SKU, modelo o código de barras.
async function resolveScan(code){
 return db.transaction(async conn=>{
  await conn.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await conn.query("SET LOCAL statement_timeout = '5000ms'");
  return rows(`SELECT * FROM (
   SELECT p.id AS identity,p.title AS code,p.archived_at IS NOT NULL AS archived,
    EXISTS(SELECT 1 FROM product_variants x WHERE x.product_id=p.id) AS "requiresVariant",
    i.id AS "stockId"
   FROM catalog p LEFT JOIN inventory i ON i.variant_id IS NULL AND i.codigo=p.title
   WHERE lower(p.title)=lower($1)
   UNION ALL
   SELECT v.id,v.sku,p.archived_at IS NOT NULL,false,i.id
   FROM product_variants v JOIN catalog p ON p.id=v.product_id
   LEFT JOIN inventory i ON i.variant_id=v.id AND i.codigo=v.sku
   WHERE v.barcode=$1 OR lower(v.sku)=lower($1)
  ) matches ORDER BY identity LIMIT 2`,[code],conn);
 });
}
module.exports={read,readLocked,resolveScan};
