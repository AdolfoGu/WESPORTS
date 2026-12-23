const db=require('../database');
// Datos agregados propios; inventario compartido. No se recuperan clientes, credenciales,
// precios, costos, descripciones ni notas libres. Ventana de días completos.
const QUERY=`
WITH bounds AS (SELECT $2::date AS today),
 days AS (SELECT today-90+i AS day FROM bounds CROSS JOIN generate_series(0,89) AS g(i)),
 own AS (
 SELECT s.inventory_id,s.cantidad,(s.registered_at AT TIME ZONE 'America/Mexico_City')::date AS day
 FROM sales s CROSS JOIN bounds b
 WHERE s.user_id=$1 AND s.status='confirmed'
 AND s.registered_at >= ((b.today-90)::timestamp AT TIME ZONE 'America/Mexico_City')
 AND s.registered_at < (b.today::timestamp AT TIME ZONE 'America/Mexico_City')
 ),
 daily AS (SELECT day,sum(cantidad) AS units FROM own GROUP BY day),
 model_daily AS (
 SELECT inventory_id,day,sum(cantidad) AS units FROM own WHERE inventory_id IS NOT NULL GROUP BY inventory_id,day
 ),
 candidates AS (
 SELECT id,codigo,cantidad-reserved_qty AS cantidad,min_stock FROM inventory WHERE cantidad-reserved_qty<=min_stock
 ORDER BY cantidad-reserved_qty,codigo,id LIMIT 30
 )
SELECT jsonb_build_object(
 'from',(SELECT to_char(today-90,'YYYY-MM-DD') FROM bounds),
 'to',(SELECT to_char(today-1,'YYYY-MM-DD') FROM bounds),
 'series',(SELECT jsonb_agg(jsonb_build_object('day',to_char(d.day,'YYYY-MM-DD'),'units',COALESCE(a.units,0)::text) ORDER BY d.day) FROM days d LEFT JOIN daily a USING(day)),
 'stock',COALESCE((SELECT jsonb_agg(jsonb_build_object('code',c.codigo,'units',c.cantidad::text,'min',c.min_stock::text,
 'series',(SELECT jsonb_agg(COALESCE(m.units,0)::text ORDER BY d.day) FROM days d LEFT JOIN model_daily m ON m.day=d.day AND m.inventory_id=c.id)) ORDER BY c.cantidad,c.codigo,c.id) FROM candidates c),'[]'::jsonb),
 'alertCount',(SELECT count(*)::text FROM inventory WHERE cantidad-reserved_qty<=min_stock)
) AS result
`;
async function read(owner,today){
 // La cuenta de la aplicación conserva permisos históricos, pero esta consulta se ejecuta
 // dentro de una transacción READ ONLY con tiempo de ejecución acotado.
 return db.transaction(async c=>{
  await c.query('SET TRANSACTION READ ONLY');
  await c.query("SET LOCAL statement_timeout = '5000ms'");
  const r=await c.query(QUERY,[owner,today]);return r.rows[0].result;
 });
}
module.exports={read};
