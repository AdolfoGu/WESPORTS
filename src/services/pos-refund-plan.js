'use strict';
// RC7: cálculo puro para devolución integral. No registra devolución ni modifica existencias.
const {BusinessError}=require('../errors/business-error');
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const id=v=>typeof v==='string'&&/^[a-f0-9]{24}$/.test(v);
const invalid=()=>new BusinessError(409,'La operación no admite devolución integral automática.');
function planFullRefund(receipt,lines){
 if(!receipt||!id(receipt.id)||receipt.refunded||!Array.isArray(lines)||lines.length<1||lines.length>80||
 !['total','cash','card','transfer','change'].every(k=>int(receipt[k],0,999999999))||receipt.change>receipt.cash)throw invalid();
 const credit=receipt.credit??0;
 if(!int(credit,0,999999999))throw invalid();
 const seen=new Set(),stock=new Map();let total=0n;
 const parts=lines.map(l=>{
  if(!l||!id(l.id)||!id(l.inventoryId)||seen.has(l.id)||l.status!=='confirmed'||!int(l.qty,1,Number.MAX_SAFE_INTEGER)||!int(l.price,0,999999999))throw invalid();
  seen.add(l.id);
  const amount=BigInt(l.qty)*BigInt(l.price);
  const quantity=(stock.get(l.inventoryId)??0n)+BigInt(l.qty);
  if(quantity>BigInt(Number.MAX_SAFE_INTEGER))throw invalid();
  stock.set(l.inventoryId,quantity);total+=amount;
  return {saleId:l.id,inventoryId:l.inventoryId,qty:l.qty,unitPriceCents:l.price,refundCents:amount};
 });
 const cash=receipt.cash-receipt.change;
 if(total!==BigInt(receipt.total)||BigInt(cash)+BigInt(receipt.card)+BigInt(receipt.transfer)+BigInt(credit)!==total)throw invalid();
 return {receiptId:receipt.id,total,cash,card:receipt.card,transfer:receipt.transfer,credit,lines:parts,stock:[...stock].sort(([a],[b])=>a.localeCompare(b)).map(([inventoryId,qty])=>({inventoryId,qty:Number(qty)}))};
}
module.exports={planFullRefund};
