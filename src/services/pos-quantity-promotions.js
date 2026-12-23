'use strict';
// Motor puro por SKU, utilizado por la cotización v5.
const {netPrice}=require('./pos-discounts');
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const invalid=()=>new TypeError('Promoción por cantidad inválida.');
function validateQuantityRule(rule){
 if(!rule||!['bundle','nth','volume'].includes(rule.kind))throw invalid();
 if(rule.kind==='bundle'){
  if(!int(rule.buy,2,1000)||!int(rule.pay,1,rule.buy-1))throw invalid();
 }else if(rule.kind==='nth'){
  if(!int(rule.every,2,1000)||!int(rule.bps,1,10000))throw invalid();
 }else if(!int(rule.minimum,2,1000)||!int(rule.bps,1,10000))throw invalid();
 return rule;
}
// Una partida por SKU; no repartir descuentos entre SKUs ni acumular reglas.
// Los segmentos preservan precios unitarios enteros para futura persistencia.
function quoteQuantity(line,rule=null){
 if(!line||!int(line.qty,1,Number.MAX_SAFE_INTEGER)||!int(line.priceCents,0,999999999))throw invalid();
 const qty=line.qty,price=line.priceCents;
 let discountedQty=0,discountedPrice=price,groups=0;
 if(rule!==null){
  validateQuantityRule(rule);
  if(rule.kind==='bundle'){
   groups=Number(BigInt(qty)/BigInt(rule.buy));
   discountedQty=groups*(rule.buy-rule.pay);discountedPrice=0;
  }else if(rule.kind==='nth'){
   groups=Number(BigInt(qty)/BigInt(rule.every));
   discountedQty=groups;discountedPrice=netPrice(price,rule.bps);
  }else if(qty>=rule.minimum){
   groups=1;discountedQty=qty;discountedPrice=netPrice(price,rule.bps);
  }
 }
 const segments=[];
 const regularQty=qty-discountedQty;
 if(regularQty)segments.push({kind:'regular',qty:regularQty,unitPriceCents:price});
 if(discountedQty)segments.push({kind:'discounted',qty:discountedQty,unitPriceCents:discountedPrice});
 const originalTotal=BigInt(qty)*BigInt(price);
 const total=segments.reduce((sum,s)=>sum+BigInt(s.qty)*BigInt(s.unitPriceCents),0n);
 return {qty,originalPriceCents:price,groups,segments,originalTotal,total,savings:originalTotal-total};
}
module.exports={validateQuantityRule,quoteQuantity};
