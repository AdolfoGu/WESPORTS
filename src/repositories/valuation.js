const {rows}=require('./common');
// Exact arithmetic in PostgreSQL NUMERIC, returned as decimal strings (centavos).
// Zero is a registered amount; NULL means unknown. Compare margin only on the
// same population of units with both amounts recorded.
const sql=String.raw`
WITH scopes(scope) AS (VALUES ('physical'),('reserved'),('available')),
 balances AS (
  SELECT v.scope,v.qty,i.cost_cents,i.price_cents
  FROM inventory i CROSS JOIN LATERAL (VALUES
   ('physical',i.cantidad),('reserved',i.reserved_qty),('available',i.cantidad-i.reserved_qty)
  ) v(scope,qty)
 )
 SELECT s.scope,
  coalesce(sum(b.qty),0)::text AS units,
  coalesce(sum(b.qty) FILTER(WHERE b.cost_cents IS NULL),0)::text AS "missingCostUnits",
  coalesce(sum(b.qty) FILTER(WHERE b.price_cents IS NULL),0)::text AS "missingPriceUnits",
  coalesce(sum(b.qty) FILTER(WHERE b.cost_cents IS NULL OR b.price_cents IS NULL),0)::text AS "missingComparableUnits",
  coalesce(sum(b.qty::numeric*b.cost_cents),0)::text AS "costCents",
  coalesce(sum(b.qty::numeric*b.price_cents),0)::text AS "potentialCents",
  coalesce(sum(b.qty::numeric*(b.price_cents-b.cost_cents)) FILTER(WHERE b.price_cents IS NOT NULL AND b.cost_cents IS NOT NULL),0)::text AS "marginCents",
  coalesce(sum(b.qty::numeric*b.price_cents) FILTER(WHERE b.price_cents IS NOT NULL AND b.cost_cents IS NOT NULL),0)::text AS "comparableRevenueCents"
 FROM scopes s LEFT JOIN balances b ON b.scope=s.scope
 GROUP BY s.scope
 ORDER BY CASE s.scope WHEN 'physical' THEN 1 WHEN 'reserved' THEN 2 ELSE 3 END
`;
async function valuation(){
 const balances=await rows(sql);
 return balances.map(b=>{
  const margin=BigInt(b.marginCents),revenue=BigInt(b.comparableRevenueCents);
  // Signed percentage, rounded to nearest tenth of a percent, no float loss.
  const ratio=revenue>0n?(margin<0n?-1n:1n)*(((margin<0n?-margin:margin)*1000n+revenue/2n)/revenue):null;
  return {...b,marginPercent:ratio===null?null:(ratio<0n?'-':'')+((ratio<0n?-ratio:ratio)/10n).toString()+'.'+((ratio<0n?-ratio:ratio)%10n).toString()};
 });
}
module.exports={valuation};
