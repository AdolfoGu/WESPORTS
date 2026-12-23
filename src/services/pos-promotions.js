'use strict';
const {netPrice}=require('./pos-discounts');
const scopes=new Set(['all','product','sku','brand','category']);
const compare=(a,b)=>a<b?-1:a>b?1:0;
const identity=/^[0-9a-f]{24}$/;
const text=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max&&v.trim()===v&&!/[\u0000-\u001f\u007f]/.test(v);
const instant=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
function validateRule(r){
 if(!r||typeof r.id!=='string'||!identity.test(r.id)||!text(r.name,100)||
 !scopes.has(r.scope)||typeof r.enabled!=='boolean'||
 !Number.isInteger(r.bps)||r.bps<1||r.bps>10000||
 !Number.isInteger(r.priority)||r.priority<0||r.priority>1000||
 !instant(r.startsAt)||!instant(r.endsAt)||r.startsAt>=r.endsAt||
 (r.scope==='all'?r.target!==null:!text(r.target,100)))
 throw new TypeError('Regla de promoción inválida.');
 return r;
}
function matches(rule,line){
 switch(rule.scope){
  case 'all':return true;
  case 'product':return line.model===rule.target;
  case 'sku':return line.sku===rule.target;
  case 'brand':return line.brand===rule.target;
  case 'category':return line.category===rule.target;
  default:return false;
 }
}
// Pure calculation only. Inputs must come from trusted database snapshots.
// A rule applies at startsAt inclusive, endsAt exclusive. No stacking.
function quotePromotions(lines,rules,at,manual={bps:0,reason:null}){
 if(!Array.isArray(lines)||lines.length>40||!Array.isArray(rules)||rules.length>1000||
 !instant(at)||!manual||!Number.isInteger(manual.bps)||manual.bps<0||manual.bps>10000||
 (manual.bps>0?!text(manual.reason,200):manual.reason!==null))
 throw new TypeError('Cotización de promociones inválida.');
 const active=rules.map(validateRule);
 if(new Set(active.map(r=>r.id)).size!==active.length)throw new TypeError('Promociones duplicadas.');
 const ranked=active.filter(r=>r.enabled&&r.startsAt<=at&&at<r.endsAt)
  .sort((a,b)=>b.priority-a.priority||b.bps-a.bps||compare(a.id,b.id));
 const seen=new Set();
 let originalTotal=0n,total=0n;
 const quoted=lines.map(line=>{
  if(!line||typeof line.id!=='string'||!identity.test(line.id)||seen.has(line.id)||
  !Number.isSafeInteger(line.qty)||line.qty<1||
  !Number.isSafeInteger(line.priceCents)||line.priceCents<0||line.priceCents>999999999)
   throw new TypeError('Partida de promoción inválida.');
  seen.add(line.id);
  const rule=manual.bps?null:ranked.find(r=>matches(r,line));
  const bps=manual.bps||rule?.bps||0;
  const net=netPrice(line.priceCents,bps);
  originalTotal+=BigInt(line.priceCents)*BigInt(line.qty);
  total+=BigInt(net)*BigInt(line.qty);
  return {id:line.id,qty:line.qty,originalPriceCents:line.priceCents,netPriceCents:net,
   discountBps:bps,source:manual.bps?'manual':rule?'promotion':'none',
   promotionId:rule?.id??null,promotionName:rule?.name??null,promotionRevision:rule?.revision??null,
   reason:manual.bps?manual.reason:null};
 });
 return {lines:quoted,originalTotal,total,savings:originalTotal-total};
}
module.exports={validateRule,quotePromotions};
