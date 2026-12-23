const db=require('../database');
const {row,rows}=require('./common');
const {BusinessError}=require('../errors/business-error');
const MAX_EXPORT=1000;
// Sólo inventario vinculado a productos activos. No se revelan ventas individuales.
const from=` FROM inventory i LEFT JOIN product_variants v ON v.id=i.variant_id
 JOIN catalog p ON p.id=v.product_id OR (i.variant_id IS NULL AND p.title=i.codigo)
 WHERE p.archived_at IS NULL AND
 ($1::text='' OR strpos(translate(lower(concat_ws(' ',i.codigo,i.descripcion,p.title,p.product_name,v.barcode)),'áéíóúüñ','aeiouun'),translate(lower($1::text),'áéíóúüñ','aeiouun'))>0)
 AND ($2::text='all' OR i.cantidad-i.reserved_qty<=i.min_stock)`;
async function read(f,today,includeDemand){
 return db.transaction(async c=>{
  await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await c.query("SET LOCAL statement_timeout = '5000ms'");
  const count=await row('SELECT count(*) AS total'+from,[f.q,f.scope],c);
  const exporting=f.format!=='html'&&f.format!==undefined;
  if(exporting&&count.total>MAX_EXPORT)throw new BusinessError(400,'Más de 1,000 registros. Reduce los filtros para exportar sin truncamiento.');
  const size=exporting?MAX_EXPORT:25,pages=Math.max(1,Math.ceil(count.total/size)),page=exporting?1:Math.min(f.page,pages);
  const records=await rows('SELECT i.id,i.codigo AS code,p.title AS model,i.descripcion AS description,i.cantidad::text AS physical,i.reserved_qty::text AS reserved,(i.cantidad-i.reserved_qty)::text AS available,i.min_stock::text AS minimum'+from+' ORDER BY CASE WHEN i.cantidad=i.reserved_qty THEN 0 WHEN i.cantidad-i.reserved_qty<=i.min_stock THEN 1 ELSE 2 END, i.cantidad-i.reserved_qty,i.codigo,i.id LIMIT $3 OFFSET $4',[f.q,f.scope,size,(page-1)*size],c);
  if(includeDemand&&records.length){
   const demand=await rows(`WITH bounds AS (SELECT $2::date AS today),
    days AS (SELECT today-90+i AS day FROM bounds CROSS JOIN generate_series(0,89) g(i)),
    daily AS (SELECT s.inventory_id,(s.registered_at AT TIME ZONE 'America/Mexico_City')::date AS day,sum(s.cantidad) AS units
     FROM sales s CROSS JOIN bounds b WHERE s.inventory_id::text=ANY($1::text[]) AND s.status='confirmed'
      AND s.registered_at>=((b.today-90)::timestamp AT TIME ZONE 'America/Mexico_City')
      AND s.registered_at<(b.today::timestamp AT TIME ZONE 'America/Mexico_City') GROUP BY 1,2)
    SELECT ids.id, jsonb_agg(coalesce(d.units,0)::text ORDER BY days.day) AS series
    FROM unnest($1::text[]) ids(id) CROSS JOIN days LEFT JOIN daily d ON d.inventory_id=ids.id AND d.day=days.day GROUP BY ids.id`,[records.map(x=>x.id),today],c);
   const byId=new Map(demand.map(x=>[x.id,x.series]));for(const record of records)record.series=byId.get(record.id);
  }
  return {records,total:count.total,pages,page,size};
 });
}
module.exports={read};
