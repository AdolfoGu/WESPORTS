'use strict';
const db=require('../database'),{row,rows}=require('../repositories/common'),{can}=require('../permissions'),{BusinessError}=require('../errors/business-error');
const receipts=require('../repositories/pos-receipts'),tx=require('../repositories/stock-transactions'),movements=require('../repositories/movements'),{lockIdentity}=require('../repositories/product-identity'),cash=require('./pos-cash'),{planFullRefund}=require('./pos-refund-plan');
const credit=require('./pos-credit');
const valid=id=>typeof id==='string'&&/^[a-f0-9]{24}$/.test(id);
const fail=(status,message)=>new BusinessError(status,message);
function authorize(user){if(!can(user,'sales:write')||!valid(user.id))throw fail(403,'Sin permiso para devolver operaciones.');}
const ready=async(c=db)=>[20,21].includes((await row('SELECT max(version) AS version FROM schema_version',[],c)).version);
async function returnFull(user,{receiptId,requestId,sessionId,reason,confirmed}={}){
 authorize(user);
 if(!valid(receiptId)||!valid(requestId)||!valid(sessionId)||confirmed!=='yes'||typeof reason!=='string'||!reason.trim()||reason.trim().length>200||/[\u0000-\u001f\u007f]/.test(reason))throw fail(400,'Confirma la devolución e indica un motivo válido.');
 const why=reason.trim();
 return db.transaction(async c=>{
  if(!(await ready(c)))throw fail(409,'Devoluciones aún no habilitadas.');
  for(const id of [...new Set([receiptId,requestId])].sort())await tx.lockRequest(c,id);
  const r=await receipts.byId(c,receiptId);
  if(!r||r.owner!==user.id)throw fail(404,'Operación no encontrada.');
  const previous=await row('SELECT * FROM pos_refunds WHERE receipt_id=$1 OR id=$2',[receiptId,requestId],c);
  if(previous){
   if(previous.receipt_id!==receiptId||previous.id!==requestId||previous.user_id!==user.id||previous.session_id!==sessionId||previous.reason!==why)throw fail(409,'La referencia o la operación ya tiene una devolución.');
   return {refund:previous,repeated:true};
  }
  await cash.lockOpen(c,user,sessionId);
  const creditEnabled=await credit.ready(c);
  if(creditEnabled)await credit.prepareRefund(c,user,r);
  const ls=await rows('SELECT s.id,s.inventory_id AS "inventoryId",s.cantidad AS qty,s.price_cents AS price,s.status,s.modelo AS code FROM pos_receipt_lines l JOIN sales s ON s.id=l.sale_id WHERE l.receipt_id=$1 ORDER BY s.id',[receiptId],c);
  const plan=planFullRefund(r,ls);
  if(plan.cash>(await row('SELECT wesports.pos_cash_expected($1) AS balance',[sessionId],c)).balance)throw fail(409,'Efectivo insuficiente en caja para devolver.');
  await lockIdentity(c);
  for(const st of plan.stock){
   const s=await tx.lockStock(c,st.inventoryId),group=ls.filter(l=>l.inventoryId===st.inventoryId);
   if(!s||group.some(l=>l.code!==s.codigo)||s.cantidad>Number.MAX_SAFE_INTEGER-st.qty||s.stock_revision>Number.MAX_SAFE_INTEGER-group.length)throw fail(409,'No es posible restituir todas las existencias.');
  }
  const values=[requestId,receiptId,user.id,sessionId,why,Number(plan.total),plan.cash,plan.card,plan.transfer];
  const refund=creditEnabled?await row('INSERT INTO pos_refunds(id,receipt_id,user_id,session_id,reason,total_cents,cash_cents,card_cents,transfer_cents,credit_cents) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *',[...values,plan.credit],c):await row('INSERT INTO pos_refunds(id,receipt_id,user_id,session_id,reason,total_cents,cash_cents,card_cents,transfer_cents) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',values,c);
  if(creditEnabled)await credit.reverse(c,user,r);
  for(const l of plan.lines){
   await movements.context(c,{actor:user.id,kind:'cancel',saleId:l.saleId,reason:'Devolucion POS '+refund.id});
   await tx.restore(c,l.inventoryId,l.qty);
   await tx.markCancelled(c,l.saleId,user.id);
  }
  return {refund,repeated:false};
 });
}
module.exports={ready,returnFull};
