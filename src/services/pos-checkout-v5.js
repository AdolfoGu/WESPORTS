'use strict';
const db=require('../database'),tx=require('../repositories/stock-transactions'),repo=require('../repositories/pos'),receipts=require('../repositories/pos-receipts'),rules=require('../repositories/pos-quantity-rules');
const quote=require('./pos-quantity-quote');
const cash=require('./pos-cash');
const credit=require('./pos-credit');
const {discount}=require('./pos-discounts'),{payments,MAX}=require('./pos-payments'),movements=require('../repositories/movements'),{images}=require('../repositories/catalog'),{lockIdentity}=require('../repositories/product-identity'),{BusinessError}=require('../errors/business-error');
const conflict=message=>new BusinessError(409,message);
const ordered=ls=>[...ls].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
const sameLines=(a,b)=>JSON.stringify(ordered(a).map(({id,qty})=>({id,qty})))===JSON.stringify(ordered(b).map(({id,qty})=>({id,qty})));
async function checkoutV5(user,saved,q,body,cartOf){
 const d=discount(user,body),lines=q.lines,segments=lines.flatMap(l=>quote.expand(q.cartId,l,d));
 const total=segments.reduce((n,s)=>n+BigInt(s.qty)*BigInt(s.net),0n);
 if(new Set(segments.map(s=>s.saleId)).size!==segments.length||lines.reduce((n,l)=>n+BigInt(l.qty)*BigInt(l.price),0n)>BigInt(MAX))throw conflict('Cotización fuera de límite.');
 return db.transaction(async c=>{
  if(!(await rules.ready(c)))throw conflict('Cambió la versión de cotización. Recarga el carrito.');
  const cashRequired=await cash.ready(c),creditEnabled=await credit.ready(c);
  const payment=credit.tender(user,total,body,creditEnabled);
  for(const id of [...new Set([q.cartId,...segments.map(s=>s.saleId)])].sort())await tx.lockRequest(c,id);
  const prior=await receipts.byId(c,q.cartId),existing=[];
  for(const s of segments)existing.push(await tx.previous(c,s.saleId));
  if(prior||existing.some(Boolean)){
   if(!prior||prior.owner!==user.id||prior.discountBps!==d.bps||prior.discountReason!==d.reason||['total','cash','card','transfer','change',...(creditEnabled?['credit','customerId']:[])].some(k=>prior[k]!==payment[k]))throw conflict('Operación registrada con otros datos.');
   const linked=await receipts.saleIdsV5(c,q.cartId);
   if(linked.length!==segments.length||!existing.every((p,i)=>p&&p.Usuario===user.id&&p.inventoryId===segments[i].id&&p.CantidadV===segments[i].qty&&p.priceCents===segments[i].net&&p.status==='confirmed')||!linked.every(x=>segments.some(s=>s.saleId===x.id&&s.price===x.originalPrice&&s.kind===x.kind&&s.promotionId===x.promotionId&&s.promotionRevision===x.promotionRevision&&s.promotionBps===x.promotionBps)))throw conflict('Operación registrada con otras partidas.');
   return {cartId:q.cartId,total,count:lines.length,repeated:true,payment};
  }
  if(saved?.cartId!==q.cartId||!sameLines(cartOf(user,saved),lines))throw conflict('El carrito cambió. Recarga y confirma nuevamente.');
  if(cashRequired)await cash.lockOpen(c,user,q.cashSession);
  else if(q.cashSession)throw conflict('Cambió la versión de caja. Recarga el carrito.');
  if(creditEnabled)await credit.prepare(c,user,payment);
  await rules.lock(c);await lockIdentity(c);
  const stocks=new Map(),snapshots=[];
  for(const l of lines){
   const identity=await tx.stockIdentity(c,l.id);
   if(!identity)throw conflict('Producto no disponible.');
   const model=await images.lockForSale(identity.codigo,identity.variant_id,c);
   if(!model||model.archivedAt)throw conflict('Producto no activo.');
   stocks.set(l.id,{identity});
  }
  for(const l of lines){
   const {identity}=stocks.get(l.id),s=await tx.lockStock(c,l.id),eligible=await repo.readLocked(c,l.id,true);
   const count=segments.filter(x=>x.id===l.id).length;
   if(!s||!eligible?.eligible||s.codigo!==identity.codigo||s.variant_id!==identity.variant_id||s.stock_revision!==l.revision||s.price_cents!==l.price||s.cantidad-s.reserved_qty<l.qty||s.stock_revision>Number.MAX_SAFE_INTEGER-count)throw conflict('Cambió el precio, identidad o disponibilidad. Recarga el carrito.');
   stocks.set(l.id,s);snapshots.push({...eligible,qty:l.qty});
  }
  const current=await rules.current(c),now=new Date();
  const priced=quote.calculate(snapshots,current,now.getTime());
  if(priced.lines.some((l,i)=>!quote.same(quote.evidence(l),{promotionId:lines[i].promotionId,promotionRevision:lines[i].promotionRevision,promotionBps:lines[i].promotionBps,kind:lines[i].kind,segments:lines[i].segments})))throw conflict('Cambió una promoción. Recarga el carrito antes de cobrar.');
  const date=[now.getDate(),now.getMonth()+1,now.getFullYear()].join('/');
  await receipts.insertV5(c,q.cartId,user.id,now,payment,d);
  for(const l of segments){
   const s=stocks.get(l.id);
   await movements.context(c,{actor:user.id,kind:'sale',saleId:l.saleId,reason:'Venta POS '+q.cartId});
   await tx.subtract(c,l.id,l.qty);
   await tx.insertSale(c,l.saleId,l.qty,s.codigo,date,user.id,l.id,now,l.net,s.cost_cents,s.product_code,s.variant_size,s.variant_color);
   await receipts.linkV5(c,q.cartId,l);
  }
  if(creditEnabled)await credit.attachCharge(c,user,q.cartId,payment);
  if(cashRequired)await cash.attachSale(c,user,q.cartId,q.cashSession);
  return {cartId:q.cartId,total,count:lines.length,repeated:false,payment};
 });
}
module.exports={checkoutV5};
