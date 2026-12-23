'use strict';
const {quotePromotions}=require('./pos-promotions');
const {netPrice}=require('./pos-discounts');
function calculate(items,rules,at){
 return quotePromotions(items.map(l=>({id:l.id,qty:l.qty,priceCents:l.priceCents,model:l.promotionModel,sku:l.promotionSku,brand:l.promotionBrand,category:l.promotionCategory})),rules,at);
}
const evidence=l=>({promotionId:l.promotionId,promotionRevision:l.promotionRevision,promotionBps:l.discountBps});
function validEvidence(l){
 return l.promotionId===null?l.promotionRevision===null&&l.promotionBps===0:
 typeof l.promotionId==='string'&&/^[a-f0-9]{24}$/.test(l.promotionId)&&Number.isInteger(l.promotionRevision)&&l.promotionRevision>=1&&l.promotionRevision<=2147483647&&Number.isInteger(l.promotionBps)&&l.promotionBps>=1&&l.promotionBps<=10000;
}
const same=(a,b)=>a.promotionId===b.promotionId&&a.promotionRevision===b.promotionRevision&&a.promotionBps===b.promotionBps;
const none=()=>({promotionId:null,promotionRevision:null,promotionBps:0});
function effective(line,manual){
 const e=manual.bps?none():{promotionId:line.promotionId??null,promotionRevision:line.promotionRevision??null,promotionBps:line.promotionBps??0};
 return {...e,net:netPrice(line.price,manual.bps||e.promotionBps)};
}
module.exports={calculate,evidence,validEvidence,same,none,effective};
