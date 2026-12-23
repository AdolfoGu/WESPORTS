'use strict';
// Exclusivo del esquema candidato 18; no utilizado por las rutas RC4.2.
const db=require('../database');
const {row,rows}=require('./common');
const base=require('./pos-promotions');
const fields='promotion_id AS id,revision,name,scope,target,discount_bps AS bps,priority,enabled,starts_at AS "startsAt",ends_at AS "endsAt",actor_id AS "actorId",recorded_at AS "recordedAt",rule_kind AS kind,group_qty AS "groupQty",pay_qty AS "payQty"';
const normalize=r=>r?{...r,startsAt:r.startsAt.getTime(),endsAt:r.endsAt.getTime()}:null;
const ready=async(c=db)=>[18,19,20,21].includes((await row('SELECT max(version) AS version FROM schema_version',[],c)).version);
const current=async(c=db)=>(await rows('SELECT DISTINCT ON (promotion_id) '+fields+' FROM pos_promotion_revisions ORDER BY promotion_id,revision DESC',[],c)).map(normalize);
const latest=async(c,id)=>normalize(await row('SELECT '+fields+' FROM pos_promotion_revisions WHERE promotion_id=$1 ORDER BY revision DESC LIMIT 1',[id],c));
const history=async(c,id)=>(await rows('SELECT '+fields+' FROM pos_promotion_revisions WHERE promotion_id=$1 ORDER BY revision DESC LIMIT 100',[id],c)).map(normalize);
const append=async(c,r,revision,actorId)=>normalize(await row('INSERT INTO pos_promotion_revisions(promotion_id,revision,name,scope,target,discount_bps,priority,enabled,starts_at,ends_at,actor_id,rule_kind,group_qty,pay_qty) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING '+fields,
 [r.id,revision,r.name,r.scope,r.target,r.bps,r.priority,r.enabled,new Date(r.startsAt),new Date(r.endsAt),actorId,r.kind,r.groupQty,r.payQty],c));
module.exports={ready,current,latest,history,append,lock:base.lock,targetExists:base.targetExists};
