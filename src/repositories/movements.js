const {rows,row}=require('./common');
const db=require('../database');
const context=(c,{actor,kind,reason,saleId}={})=>c.query("SELECT set_config('wesports.actor',$1,true),set_config('wesports.movement',$2,true),set_config('wesports.reason',$3,true),set_config('wesports.sale_id',$4,true)",[actor||'',kind||'',reason||'',saleId||'']);
const recent=()=>rows('SELECT id::text,codigo,kind,before_qty,after_qty,reason,occurred_at FROM inventory_movements ORDER BY id DESC LIMIT 100');
async function kardex(f){
 return db.transaction(async c=>{
  await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const stock=await row('SELECT i.id,i.codigo,i.descripcion,i.cantidad,i.reserved_qty AS "reservedQty",i.cantidad-i.reserved_qty AS "availableQty",v.sku,p.title AS "productCode",v.size_label AS size,v.color_label AS color FROM inventory i LEFT JOIN product_variants v ON v.id=i.variant_id LEFT JOIN catalog p ON p.id=v.product_id WHERE i.id=$1',[f.id],c);
  if(!stock)return null;
  const physical="SELECT id,'physical'::text AS source,codigo,kind,before_qty,after_qty,reason,occurred_at,actor_id,sale_id FROM inventory_movements WHERE inventory_id=$1";
  const reservation="SELECT id,'reservation'::text AS source,codigo,CASE WHEN after_qty>before_qty THEN 'reserve' ELSE 'release' END AS kind,before_qty,after_qty,reason,occurred_at,actor_id,NULL::text AS sale_id FROM inventory_reservation_events WHERE inventory_id=$1";
  const sql=f.type==='physical'?physical:f.type==='reservation'?reservation:physical+' UNION ALL '+reservation;
  const total=(await row('SELECT count(*) AS n FROM ('+sql+') e',[f.id],c)).n;
  const size=25,pages=Math.max(1,Math.ceil(total/size)),page=Math.min(pages,Math.max(1,Number.isSafeInteger(f.page)?f.page:1));
  const events=await rows('SELECT e.id::text,e.source,e.codigo,e.kind,e.before_qty,e.after_qty,e.reason,e.occurred_at,e.actor_id,e.sale_id,u.name AS actor FROM ('+sql+') e LEFT JOIN users u ON u.id=e.actor_id ORDER BY e.occurred_at DESC,e.source,e.id DESC LIMIT $2 OFFSET $3',[f.id,size,(page-1)*size],c);
  return {stock,events,total,page,pages,size};
 });
}
module.exports={context,recent,kardex};
