// Una sentencia SQL: todas las métricas comparten el mismo snapshot de lectura.
const db=require('../database');
const QUERY=`
WITH bounds AS (
 SELECT $3::date AS last_day, $3::date-($2::integer-1) AS first_day
), days AS (
 SELECT first_day+i AS day FROM bounds CROSS JOIN generate_series(0,$2::integer-1) AS g(i)
), scoped_sales AS (
 SELECT s.modelo,s.cantidad,s.status,s.price_cents,s.cost_cents,(s.registered_at AT TIME ZONE 'America/Mexico_City')::date AS day
 FROM sales s CROSS JOIN bounds b
 WHERE s.user_id=$1 AND s.status IN ('confirmed','cancelled')
 AND s.registered_at >= (b.first_day::timestamp AT TIME ZONE 'America/Mexico_City')
 AND s.registered_at < ((b.last_day+1)::timestamp AT TIME ZONE 'America/Mexico_City')
), daily AS (
 SELECT day,COALESCE(sum(cantidad) FILTER (WHERE status='confirmed'),0) AS units,
 count(*) FILTER (WHERE status='confirmed') AS confirmed,
 count(*) FILTER (WHERE status='cancelled') AS cancelled
 FROM scoped_sales GROUP BY day
), ranked AS (
 SELECT modelo,sum(cantidad) AS units,count(*) AS operations
 FROM scoped_sales WHERE status='confirmed' GROUP BY modelo ORDER BY units DESC,modelo LIMIT 5
), my_orders AS (
 SELECT o.id,o.pedido,o.cliente,o.fecha FROM orders o WHERE o.user_id=$1
), period_orders AS (
 SELECT o.id,o.pedido,o.cliente,d.day,
 EXISTS(SELECT 1 FROM order_items i WHERE i.order_id=o.id AND i.user_id=$1) AS has_items
 FROM my_orders o JOIN days d ON trim(o.fecha) IN (
 to_char(d.day,'YYYY-MM-DD'),to_char(d.day,'DD/MM/YYYY'),to_char(d.day,'FMDD/FMMM/YYYY'),
 to_char(d.day,'DD/FMMM/YYYY'),to_char(d.day,'FMDD/MM/YYYY'))
), recent_orders AS (
 SELECT * FROM period_orders ORDER BY day DESC,pedido DESC,id LIMIT 5
), stock AS (
 SELECT count(*) AS models,COALESCE(sum(cantidad-reserved_qty),0) AS units,
 count(*) FILTER (WHERE cantidad-reserved_qty=0) AS empty,
 count(*) FILTER (WHERE cantidad-reserved_qty>0 AND cantidad-reserved_qty<=min_stock) AS low
 FROM inventory
), alerts AS (
 SELECT id,codigo,cantidad-reserved_qty AS cantidad,min_stock FROM inventory WHERE cantidad-reserved_qty<=min_stock ORDER BY cantidad-reserved_qty,codigo LIMIT 8
)
SELECT jsonb_build_object(
 'from',(SELECT to_char(first_day,'YYYY-MM-DD') FROM bounds),
 'to',(SELECT to_char(last_day,'YYYY-MM-DD') FROM bounds),
 'sales',jsonb_build_object(
 'confirmed',count(*) FILTER(WHERE status='confirmed')::text,
 'cancelled',count(*) FILTER(WHERE status='cancelled')::text,
 'units',COALESCE(sum(cantidad) FILTER(WHERE status='confirmed'),0)::text,
 'cancelledUnits',COALESCE(sum(cantidad) FILTER(WHERE status='cancelled'),0)::text,
 'legacy',(SELECT count(*)::text FROM sales WHERE user_id=$1 AND status='legacy')),
 'finance',jsonb_build_object(
 'priced',count(*) FILTER(WHERE status='confirmed' AND price_cents IS NOT NULL)::text,
 'complete',count(*) FILTER(WHERE status='confirmed' AND price_cents IS NOT NULL AND cost_cents IS NOT NULL)::text,
 'revenue',sum(cantidad::numeric*price_cents) FILTER(WHERE status='confirmed' AND price_cents IS NOT NULL)::text,
 'margin',sum(cantidad::numeric*(price_cents-cost_cents)) FILTER(WHERE status='confirmed' AND price_cents IS NOT NULL AND cost_cents IS NOT NULL)::text),
 'series',(SELECT jsonb_agg(jsonb_build_object('day',to_char(d.day,'YYYY-MM-DD'),'units',COALESCE(a.units,0)::text,'confirmed',COALESCE(a.confirmed,0)::text,'cancelled',COALESCE(a.cancelled,0)::text) ORDER BY d.day) FROM days d LEFT JOIN daily a USING(day)),
 'ranking',COALESCE((SELECT jsonb_agg(jsonb_build_object('model',modelo,'units',units::text,'operations',operations::text) ORDER BY units DESC,modelo) FROM ranked),'[]'::jsonb),
 'orders',jsonb_build_object(
 'total',(SELECT count(*)::text FROM period_orders),
 'withItems',(SELECT count(*)::text FROM period_orders WHERE has_items),
 'withoutItems',(SELECT count(*)::text FROM period_orders WHERE NOT has_items),
 'allTime',(SELECT count(*)::text FROM my_orders)),
 'recentOrders',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'number',pedido,'customer',cliente,'day',to_char(day,'YYYY-MM-DD'),'hasItems',has_items) ORDER BY day DESC,pedido DESC,id) FROM recent_orders),'[]'::jsonb),
 'inventory',(SELECT jsonb_build_object('models',models::text,'units',units::text,'empty',empty::text,'low',low::text) FROM stock),
 'alerts',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'code',codigo,'units',cantidad::text,'min',min_stock::text) ORDER BY cantidad,codigo) FROM alerts),'[]'::jsonb)
) AS summary FROM scoped_sales
`;
async function summary(userId,days,lastDay,client=db){
 const result=await client.query(QUERY,[userId,days,lastDay]);
 return result.rows[0].summary;
}
module.exports={summary};
