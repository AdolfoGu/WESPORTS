'use strict';
const db=require('../database');
const {rows,row}=require('./common');
const fields='promotion_id AS id,revision,name,scope,target,discount_bps AS bps,priority,enabled,starts_at AS "startsAt",ends_at AS "endsAt",actor_id AS "actorId",recorded_at AS "recordedAt"';
const normalize=r=>r?{...r,startsAt:r.startsAt.getTime(),endsAt:r.endsAt.getTime()}:null;
const lock=c=>c.query('SELECT pg_advisory_xact_lock(41723,172)');
async function current(c=db){
 const records=await rows('SELECT DISTINCT ON (promotion_id) '+fields+' FROM pos_promotion_revisions ORDER BY promotion_id,revision DESC',[],c);
 return records.map(normalize);
}
const latest=async(c,id)=>normalize(await row('SELECT '+fields+' FROM pos_promotion_revisions WHERE promotion_id=$1 ORDER BY revision DESC LIMIT 1',[id],c));
async function history(c,id){
 return (await rows('SELECT '+fields+' FROM pos_promotion_revisions WHERE promotion_id=$1 ORDER BY revision DESC LIMIT 100',[id],c)).map(normalize);
}
async function append(c,r,revision,actorId){
 return normalize(await row('INSERT INTO pos_promotion_revisions(promotion_id,revision,name,scope,target,discount_bps,priority,enabled,starts_at,ends_at,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING '+fields,
 [r.id,revision,r.name,r.scope,r.target,r.bps,r.priority,r.enabled,new Date(r.startsAt),new Date(r.endsAt),actorId],c));
}
const ready=async(c=db)=>(await row('SELECT max(version) AS version FROM schema_version',[],c)).version===17;
const targetsSql=`SELECT 'product' AS scope,id::text AS id,concat_ws(' · ',title,product_name) AS label FROM catalog WHERE archived_at IS NULL
 UNION ALL SELECT 'sku',v.id::text,concat_ws(' · ',v.sku,p.title,v.size_label,v.color_label) FROM product_variants v JOIN catalog p ON p.id=v.product_id WHERE p.archived_at IS NULL
 UNION ALL SELECT 'brand',promotion_identity::text,name FROM product_brands
 UNION ALL SELECT 'category',promotion_identity::text,name FROM product_categories`;
async function targets(c,q='',selected=null){
 // Cada ámbito se limita a 50 coincidencias, más el objetivo seleccionado (si existe).
 return rows(`SELECT scope,id,label FROM (
  SELECT *,row_number() OVER(PARTITION BY scope ORDER BY lower(label),id) AS n
  FROM (${targetsSql}) x WHERE strpos(lower(label),lower($1))>0 OR scope||':'||id=$2
 ) t WHERE n<=50 OR scope||':'||id=$2 ORDER BY scope,lower(label),id`,[q,selected],c);
}
async function targetExists(c,scope,id){
 return !!(await row('SELECT id FROM ('+targetsSql+') t WHERE scope=$1 AND id=$2 LIMIT 1',[scope,id],c));
}
module.exports={lock,current,latest,history,append,ready,targets,targetExists};
