'use strict';
const {quoteQuantity,validateQuantityRule}=require('./pos-quantity-promotions');
const {validateRule}=require('./pos-promotions');
const {netPrice}=require('./pos-discounts');
const {createHash}=require('node:crypto');
const matches=(r,l)=>r.scope==='all'||r.target===({product:l.promotionModel,sku:l.promotionSku,brand:l.promotionBrand,category:l.promotionCategory})[r.scope];
const ruleOf=r=>r.kind==='bundle'?{kind:'bundle',buy:r.groupQty,pay:r.payQty}:r.kind==='nth'?{kind:'nth',every:r.groupQty,bps:r.bps}:r.kind==='volume'?{kind:'volume',minimum:r.groupQty,bps:r.bps}:null;
const regular=(l,bps=0)=>[{kind:null,qty:l.qty,unitPriceCents:netPrice(l.priceCents,bps)}];
function calculate(items,rules,at){
 const id=v=>typeof v==='string'&&/^[a-f0-9]{24}$/.test(v);
 if(!Array.isArray(items)||items.length>40||!Array.isArray(rules)||rules.length>1000||!Number.isSafeInteger(at)||at<0||
 items.some(l=>!l||!id(l.id)||!Number.isSafeInteger(l.qty)||l.qty<1||!Number.isSafeInteger(l.priceCents)||l.priceCents<0||l.priceCents>999999999)||
 new Set(items.map(l=>l.id)).size!==items.length)throw new TypeError('Cotización avanzada inválida.');
 const active=rules.filter(r=>{
  validateRule(r);
  if(!Number.isInteger(r.revision)||r.revision<1||r.revision>2147483647||!['percent','bundle','nth','volume'].includes(r.kind))throw new TypeError('Revisión de promoción inválida.');
  if(r.kind!=='percent')validateQuantityRule(ruleOf(r));
  return r.enabled&&r.startsAt<=at&&at<r.endsAt;
 });
 if(new Set(rules.map(r=>r.id)).size!==rules.length)throw new TypeError('Promociones duplicadas.');
 let originalTotal=0n,total=0n;
 const lines=items.map(l=>{
  const original=BigInt(l.qty)*BigInt(l.priceCents);
  const candidates=active.filter(r=>matches(r,l)).map(r=>{
   const segments=r.kind==='percent'?regular(l,r.bps):quoteQuantity(l,ruleOf(r)).segments;
   const total=segments.reduce((n,s)=>n+BigInt(s.qty)*BigInt(s.unitPriceCents),0n);
   return {r,segments,total,savings:original-total};
  }).filter(x=>x.savings>0n).sort((a,b)=>b.r.priority-a.r.priority||(a.savings>b.savings?-1:a.savings<b.savings?1:0)||(a.r.id<b.r.id?-1:a.r.id>b.r.id?1:0));
  const best=candidates[0],r=best?.r;
  const segments=best?.segments??regular(l),lineTotal=best?.total??original;
  originalTotal+=original;total+=lineTotal;
  return {id:l.id,qty:l.qty,promotionId:r?.id??null,promotionRevision:r?.revision??null,promotionName:r?.name??null,discountBps:r?.bps??0,kind:r?.kind??null,segments,total:lineTotal};
 });
 return {lines,originalTotal,total,savings:originalTotal-total};
}
const evidence=l=>({promotionId:l.promotionId,promotionRevision:l.promotionRevision,promotionBps:l.discountBps,kind:l.kind,segments:l.segments});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function valid(l){
 const s=l.segments;
 if(!Array.isArray(s)||s.length<1||s.length>2||s.some(x=>!x||![null,'regular','discounted'].includes(x.kind)||!Number.isSafeInteger(x.qty)||x.qty<1||!Number.isSafeInteger(x.unitPriceCents)||x.unitPriceCents<0||x.unitPriceCents>l.price)||s.reduce((n,x)=>n+BigInt(x.qty),0n)!==BigInt(l.qty))return false;
 if(l.promotionId===null)return l.promotionRevision===null&&l.promotionBps===0&&l.kind===null&&s.length===1&&s[0].kind===null&&s[0].unitPriceCents===l.price;
 return typeof l.promotionId==='string'&&/^[a-f0-9]{24}$/.test(l.promotionId)&&Number.isInteger(l.promotionRevision)&&l.promotionRevision>0&&l.promotionRevision<=2147483647&&Number.isInteger(l.promotionBps)&&l.promotionBps>=1&&l.promotionBps<=10000&&['percent','bundle','nth','volume'].includes(l.kind)&&
 (l.kind==='percent'?s.length===1&&s[0].kind===null&&s[0].unitPriceCents===netPrice(l.price,l.promotionBps):s.filter(x=>x.kind==='discounted').length===1&&s.every(x=>x.kind==='regular'?x.unitPriceCents===l.price:x.kind==='discounted'&&x.unitPriceCents===netPrice(l.price,l.promotionBps)));
}
function expand(cartId,l,d){
 const segments=d.bps?regular({qty:l.qty,priceCents:l.price},d.bps):l.segments;
 return segments.map(s=>({id:l.id,qty:s.qty,net:s.unitPriceCents,price:l.price,kind:s.kind,
  promotionId:d.bps?null:l.promotionId,promotionRevision:d.bps?null:l.promotionRevision,promotionBps:d.bps?0:s.kind==='regular'?0:l.promotionBps,
  saleId:createHash('sha256').update('wesports-pos-v5:'+cartId+':'+l.id+':'+(s.kind??'single')).digest('hex').slice(0,24)}));
}
module.exports={calculate,evidence,same,valid,expand};
