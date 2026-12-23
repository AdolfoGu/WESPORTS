'use strict';
// RC5: caja obligatoria sólo en esquema 19; datos anteriores no vinculados.
const db=require('../database'),{row,rows,newId}=require('../repositories/common'),{can}=require('../permissions'),{BusinessError}=require('../errors/business-error');
const valid=id=>typeof id==='string'&&/^[a-f0-9]{24}$/.test(id);
const fail=(status,message)=>new BusinessError(status,message);
function authorize(user){if(!can(user,'sales:write')||!valid(user.id))throw fail(403,'Sin permiso de caja.');}
function amount(value,max=999999999){
 if(typeof value!=='string'||!/^\d{1,14}(?:\.\d{1,2})?$/.test(value))throw fail(400,'Importe de caja inválido.');
 const [w,d='']=value.split('.'),c=BigInt(w)*100n+BigInt(d.padEnd(2,'0'));
 if(c>BigInt(max))throw fail(400,'Importe fuera de rango.');
 return Number(c);
}
function reason(raw,required=true){
 if(!required&&(raw===undefined||raw===''))return null;
 if(typeof raw!=='string'||!raw.trim()||raw.trim().length>200||/[\u0000-\u001f\u007f]/.test(raw))throw fail(400,'Indica un motivo válido.');
 return raw.trim();
}
const ready=async(c=db)=>[19,20,21].includes((await row('SELECT max(version) AS version FROM schema_version',[],c)).version);
async function available(user){authorize(user);return ready();}
async function requireSchema(c){if(!(await ready(c)))throw fail(409,'Caja no habilitada.');}
const current=(c,userId,lock=false)=>row('SELECT * FROM pos_cash_sessions WHERE user_id=$1 AND closed_at IS NULL'+(lock?' FOR UPDATE':''),[userId],c);
const expected=async(c,id)=>(await row('SELECT wesports.pos_cash_expected($1) AS balance',[id],c)).balance;
async function open(user,raw){
 authorize(user);const opening=amount(raw);
 return db.transaction(async c=>{
  await requireSchema(c);await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,19))',[user.id]);
  if(await current(c,user.id,true))throw fail(409,'Ya existe una caja abierta.');
  return row('INSERT INTO pos_cash_sessions(id,user_id,opening_cents) VALUES($1,$2,$3) RETURNING *',[newId(),user.id,opening],c);
 });
}
async function move(user,{sessionId,requestId,kind,value,motive}){
 authorize(user);if(!valid(sessionId)||!valid(requestId)||!['deposit','withdrawal'].includes(kind))throw fail(400,'Movimiento inválido.');
 const cents=amount(value),why=reason(motive);if(!cents)throw fail(400,'El importe debe ser mayor a cero.');
 return db.transaction(async c=>{
  await requireSchema(c);await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,19))',[requestId]);
  const session=await row('SELECT * FROM pos_cash_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE',[sessionId,user.id],c);
  if(!session)throw fail(404,'Caja no encontrada.');
  const previous=await row('SELECT * FROM pos_cash_entries WHERE id=$1',[requestId],c);
  if(previous){
   if(previous.session_id!==sessionId||previous.kind!==kind||previous.amount_cents!==cents||previous.reason!==why)throw fail(409,'Referencia ya utilizada.');
   return {entry:previous,repeated:true};
  }
  if(session.closed_at)throw fail(409,'Caja cerrada.');
  if(kind==='withdrawal'&&cents>await expected(c,sessionId))throw fail(409,'Efectivo insuficiente.');
  const entry=await row('INSERT INTO pos_cash_entries(id,session_id,kind,amount_cents,reason) VALUES($1,$2,$3,$4,$5) RETURNING *',[requestId,sessionId,kind,cents,why],c);
  return {entry,repeated:false};
 });
}
async function close(user,{sessionId,counted,motive}){
 authorize(user);if(!valid(sessionId))throw fail(400,'Caja inválida.');
 const cash=amount(counted,Number.MAX_SAFE_INTEGER);
 return db.transaction(async c=>{
  await requireSchema(c);
  const session=await row('SELECT * FROM pos_cash_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE',[sessionId,user.id],c);
  if(!session)throw fail(404,'Caja no encontrada.');
  const balance=session.closed_at?session.expected_cents:await expected(c,sessionId),why=reason(motive,balance!==cash);
  if(session.closed_at){
   if(session.counted_cents!==cash||session.closing_reason!==why)throw fail(409,'Caja cerrada con otro conteo.');
   return session;
  }
  return row('UPDATE pos_cash_sessions SET closed_at=clock_timestamp(),expected_cents=$2,counted_cents=$3,closing_reason=$4 WHERE id=$1 RETURNING *',[sessionId,balance,cash,why],c);
 });
}
// Contrato para conectar dentro de la misma transacción del futuro checkout.
async function attachSale(c,user,receiptId,sessionId){
 authorize(user);if(!valid(receiptId))throw fail(400,'Recibo inválido.');
 await requireSchema(c);
 const session=await current(c,user.id,true);
 if(!session||session.id!==sessionId)throw fail(409,'Cambió la caja. Recarga antes de cobrar.');
 const receipt=await row('SELECT user_id,cash_received_cents,change_cents FROM pos_receipts WHERE id=$1',[receiptId],c);
 if(!receipt||receipt.user_id!==user.id)throw fail(404,'Recibo no encontrado.');
 return row('INSERT INTO pos_cash_entries(id,session_id,kind,amount_cents,receipt_id) VALUES($1,$2,\'sale\',$3,$4) RETURNING *',[newId(),session.id,receipt.cash_received_cents-receipt.change_cents,receiptId],c);
}
async function status(user){
 authorize(user);
 return db.transaction(async c=>{
  await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');await requireSchema(c);
  const session=await current(c,user.id);
  if(!session)return null;
  const schema=(await row('SELECT max(version) AS version FROM schema_version',[],c)).version;
  let sql=schema>=20?"SELECT id,kind,amount_cents,receipt_id,reason,recorded_at FROM pos_cash_entries WHERE session_id=$1 UNION ALL SELECT id,'refund',cash_cents,receipt_id,reason,registered_at FROM pos_refunds WHERE session_id=$1":"SELECT id,kind,amount_cents,receipt_id,reason,recorded_at FROM pos_cash_entries WHERE session_id=$1";
  if(schema>=21)sql+=" UNION ALL SELECT id,'credit-payment',amount_cents,receipt_id,NULL::text,recorded_at FROM pos_credit_entries WHERE session_id=$1 AND kind='payment' AND method='cash'";
  return {session,expected:await expected(c,session.id),entries:await rows('SELECT * FROM ('+sql+') x ORDER BY recorded_at DESC,id LIMIT 100',[session.id],c)};
 });
}
async function history(user){
 authorize(user);await requireSchema(db);
 return rows('SELECT * FROM pos_cash_sessions WHERE user_id=$1 AND closed_at IS NOT NULL ORDER BY closed_at DESC,id LIMIT 30',[user.id]);
}
async function lockOpen(c,user,sessionId){
 authorize(user);await requireSchema(c);
 const session=await current(c,user.id,true);
 if(!session||session.id!==sessionId)throw fail(409,'Abre caja o recarga la terminal antes de cobrar.');
 return session;
}
module.exports={amount,available,ready,open,move,close,status,history,lockOpen,attachSale};
