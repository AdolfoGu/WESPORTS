const {rows}=require('./common');
// Una consulta por informe; límite explícito antes de procesar/agregar.
const sales=(owner,f)=>rows(
 "SELECT id,modelo AS model,cantidad::text AS units,status,to_char(registered_at AT TIME ZONE 'America/Mexico_City','YYYY-MM-DD') AS day,price_cents AS price,cost_cents AS cost FROM sales WHERE user_id=$1 AND status IN ('confirmed','cancelled') AND registered_at >= ($2::date::timestamp AT TIME ZONE 'America/Mexico_City') AND registered_at < (($3::date+1)::timestamp AT TIME ZONE 'America/Mexico_City') AND ($4='' OR modelo=$4) AND ($5='all' OR status=$5) ORDER BY registered_at DESC,id LIMIT 5001",
 [owner,f.from,f.to,f.model,f.status]);
const movements=f=>rows(
 "SELECT id::text,codigo AS model,kind,before_qty::text AS before,after_qty::text AS after,reason,to_char(occurred_at AT TIME ZONE 'America/Mexico_City','YYYY-MM-DD HH24:MI:SS') AS day FROM inventory_movements WHERE occurred_at >= ($1::date::timestamp AT TIME ZONE 'America/Mexico_City') AND occurred_at < (($2::date+1)::timestamp AT TIME ZONE 'America/Mexico_City') AND ($3='' OR codigo=$3) ORDER BY occurred_at DESC,id DESC LIMIT 5001",
 [f.from,f.to,f.model]);
module.exports={sales,movements};
