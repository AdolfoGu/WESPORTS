'use strict';
const db=require('../database'),{row,rows,newId}=require('../repositories/common'),{can}=require('../permissions'),{BusinessError}=require('../errors/business-error');
const {customer}=require('./pos-credit-plan'),{amount}=require('./pos-cash'),cash=require('./pos-cash'),tx=require('../repositories/stock-transactions'),{payments}=require('./pos-payments');
const valid=id=>typeof id==='string'&&/^[a-f0-9]{24}$/.test(id);
const fail=(status,message)=>new BusinessError(status,message);
const ready=async(c=db)=>(await row('SELECT max(version) AS version FROM schema_version',[],c)).version===21;
function authorize(user){if(!can(user,'pos:credit')||!valid(user.id))throw fail(403,'Sólo administración puede gestionar clientes y crédito.');}
async function requireSchema(c){if(!(await ready(c)))throw fail(409,'Clientes y crédito aún no habilitados.');}
async function available(user){authorize(user);return ready();}
const customerFields='c.*,wesports.pos_customer_due(c.id) AS due';
async function list(user){
 authorize(user);await requireSchema(db);
 return rows('SELECT '+customerFields+' FROM pos_customers c WHERE c.user_id=$1 ORDER BY lower(c.name),c.id LIMIT 1000',[user.id]);
}
async function detail(user,id){
 authorize(user);if(!valid(id))throw fail(400,'Cliente inválido.');
 return db.transaction(async c=>{
  await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');await requireSchema(c);
  const account=await row('SELECT '+customerFields+' FROM pos_customers c WHERE c.id=$1 AND c.user_id=$2',[id,user.id],c);
  if(!account)throw fail(404,'Cliente no encontrado.');
  const debts=await rows('SELECT r.id,r.total_cents,r.credit_cents,r.registered_at,wesports.pos_receipt_due(r.id) AS due FROM pos_receipts r WHERE r.customer_id=$1 AND r.credit_cents>0 AND wesports.pos_receipt_due(r.id)>0 ORDER BY r.registered_at,r.id LIMIT 100',[id],c);
  const entries=await rows('SELECT * FROM pos_credit_entries WHERE customer_id=$1 ORDER BY recorded_at DESC,id LIMIT 100',[id],c);
  return {account,debts,entries};
 });
}
async function save(user,{id=null,revision='0',name,phone,email,limit,enabled}={}){
 authorize(user);
 if(typeof revision!=='string'||!/^\d{1,10}$/.test(revision)||!['0','1'].includes(enabled)||(id!==null&&!valid(id)))throw fail(400,'Cliente inválido.');
 const rev=Number(revision),info=customer({name,phone,email}),limitCents=amount(limit);
 if(!Number.isInteger(rev)||rev<0||rev>=2147483647||(id===null?rev!==0:rev===0))throw fail(400,'Revisión inválida.');
 return db.transaction(async c=>{
  await requireSchema(c);
  if(id===null){
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,21))',[user.id]);
   if((await row('SELECT count(*) AS n FROM pos_customers WHERE user_id=$1',[user.id],c)).n>=1000)throw fail(409,'Límite de clientes alcanzado.');
   return row('INSERT INTO pos_customers(id,user_id,name,phone,email,limit_cents,enabled) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[newId(),user.id,info.name,info.phone,info.email,limitCents,enabled==='1'],c);
  }
  const prior=await row('SELECT * FROM pos_customers WHERE id=$1 AND user_id=$2 FOR UPDATE',[id,user.id],c);
  if(!prior)throw fail(404,'Cliente no encontrado.');
  if(prior.revision!==rev)throw fail(409,'El cliente cambió. Recarga antes de guardar.');
  if((await row('SELECT wesports.pos_customer_due($1) AS due',[id],c)).due>limitCents)throw fail(409,'El límite no puede ser menor al saldo pendiente.');
  return row('UPDATE pos_customers SET name=$2,phone=$3,email=$4,limit_cents=$5,enabled=$6,revision=revision+1 WHERE id=$1 RETURNING *',[id,info.name,info.phone,info.email,limitCents,enabled==='1'],c);
 });
}
function tender(user,total,body,enabled){
 const raw=body.credit??'',customerId=body.customerId||null;
 if(!enabled){
  if(customerId||raw!==''&&raw!=='0'&&raw!=='0.00')throw fail(409,'Crédito no habilitado.');
  return payments(total,body);
 }
 const credit=raw===''?0:amount(raw);
 if(customerId!==null&&!valid(customerId))throw fail(400,'Cliente inválido.');
 if(customerId||credit)authorize(user);
 if(credit>0&&!customerId)throw fail(400,'Selecciona un cliente para el crédito.');
 if(BigInt(credit)>total)throw fail(400,'El crédito supera el total.');
 return {...payments(total-BigInt(credit),body),total:Number(total),credit,customerId};
}
async function lockCustomer(c,user,id){
 authorize(user);
 const account=await row('SELECT * FROM pos_customers WHERE id=$1 AND user_id=$2 FOR UPDATE',[id,user.id],c);
 if(!account)throw fail(404,'Cliente no encontrado.');
 return account;
}
async function prepare(c,user,p){
 if(!p.customerId)return;
 const account=await lockCustomer(c,user,p.customerId);
 if(!account.enabled)throw fail(409,'Cliente inactivo.');
 const due=(await row('SELECT wesports.pos_customer_due($1) AS due',[account.id],c)).due;
 if(due+p.credit>account.limit_cents)throw fail(409,'Límite de crédito insuficiente.');
}
async function attachCharge(c,user,receiptId,p){
 if(!p.credit)return;
 await c.query("INSERT INTO pos_credit_entries(id,customer_id,receipt_id,actor_id,kind,amount_cents) VALUES($1,$2,$3,$4,'charge',$5)",[newId(),p.customerId,receiptId,user.id,p.credit]);
}
async function prepareRefund(c,user,r){
 if(!r.credit)return;
 await lockCustomer(c,user,r.customerId);
 if(await row("SELECT id FROM pos_credit_entries WHERE receipt_id=$1 AND kind='payment' LIMIT 1",[r.id],c))throw fail(409,'El crédito ya recibió abonos. Requiere conciliación antes de devolver.');
}
async function reverse(c,user,r){
 if(!r.credit)return;
 await c.query("INSERT INTO pos_credit_entries(id,customer_id,receipt_id,actor_id,kind,amount_cents) VALUES($1,$2,$3,$4,'reversal',$5)",[newId(),r.customerId,r.id,user.id,r.credit]);
}
async function pay(user,{customerId,receiptId,requestId,sessionId,value,method}={}){
 authorize(user);
 if(![customerId,receiptId,requestId,sessionId].every(valid)||!['cash','card','transfer'].includes(method))throw fail(400,'Abono inválido.');
 const cents=amount(value);if(!cents)throw fail(400,'Abono debe ser mayor a cero.');
 return db.transaction(async c=>{
  await requireSchema(c);await tx.lockRequest(c,requestId);
  const prior=await row('SELECT * FROM pos_credit_entries WHERE id=$1',[requestId],c);
  if(prior){
   if(prior.customer_id!==customerId||prior.receipt_id!==receiptId||prior.actor_id!==user.id||prior.kind!=='payment'||prior.session_id!==sessionId||prior.method!==method||prior.amount_cents!==cents)throw fail(409,'Referencia de abono ya utilizada.');
   return {entry:prior,repeated:true};
  }
  await cash.lockOpen(c,user,sessionId);
  await lockCustomer(c,user,customerId);
  const receipt=await row('SELECT id FROM pos_receipts WHERE id=$1 AND customer_id=$2 AND user_id=$3',[receiptId,customerId,user.id],c);
  if(!receipt)throw fail(404,'Venta a crédito no encontrada.');
  const due=(await row('SELECT wesports.pos_receipt_due($1) AS due',[receiptId],c)).due;
  if(cents>due)throw fail(409,'El abono supera el saldo pendiente.');
  const entry=await row("INSERT INTO pos_credit_entries(id,customer_id,receipt_id,actor_id,kind,amount_cents,session_id,method) VALUES($1,$2,$3,$4,'payment',$5,$6,$7) RETURNING *",[requestId,customerId,receiptId,user.id,cents,sessionId,method],c);
  return {entry,repeated:false};
 });
}
module.exports={ready,available,list,detail,save,tender,prepare,attachCharge,prepareRefund,reverse,pay};
