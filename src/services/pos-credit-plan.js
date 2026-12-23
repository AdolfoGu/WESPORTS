'use strict';
// RC8: reglas puras. No origina deuda, no procesa pagos, no persiste información personal.
const {BusinessError}=require('../errors/business-error');
const MAX=999999999;
const id=v=>typeof v==='string'&&/^[a-f0-9]{24}$/.test(v);
const valid=(v,min=0)=>Number.isSafeInteger(v)&&v>=min&&v<=MAX;
const bad=()=>new BusinessError(400,'Datos de crédito inválidos.');
function customer(input){
 if(!input||typeof input.name!=='string'||!input.name.trim()||input.name.trim().length>120||/[\u0000-\u001f\u007f]/.test(input.name))throw bad();
 const out={name:input.name.trim()};
 for(const [k,max] of [['phone',30],['email',254]]){
  const v=input[k]??'';if(typeof v!=='string'||v.length>max||/[\u0000-\u001f\u007f]/.test(v))throw bad();
  out[k]=v.trim()||null;
 }
 if(out.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email))throw bad();
 return out;
}
function balance(entries){
 if(!Array.isArray(entries))throw bad();
 const seen=new Set();let due=0n;
 for(const e of entries){
  if(!e||!id(e.id)||seen.has(e.id)||!['charge','payment'].includes(e.kind)||!valid(e.amountCents,1))throw bad();
  seen.add(e.id);due+=BigInt(e.amountCents)*(e.kind==='charge'?1n:-1n);
  if(due<0n||due>BigInt(MAX))throw new BusinessError(409,'Historial de crédito incompatible.');
 }
 return Number(due);
}
function propose(account,entries,event){
 if(!account||!id(account.id)||!valid(account.limitCents)||!event||!id(event.id)||!['charge','payment'].includes(event.kind)||!valid(event.amountCents,1))throw bad();
 const due=balance(entries),prior=entries.find(e=>e.id===event.id);
 if(prior){
  if(prior.kind!==event.kind||prior.amountCents!==event.amountCents)throw new BusinessError(409,'Referencia de crédito ya utilizada.');
  return {balanceCents:due,repeated:true};
 }
 if(event.kind==='charge'&&(!account.enabled||due+event.amountCents>account.limitCents))throw new BusinessError(409,'Crédito no disponible o límite insuficiente.');
 if(event.kind==='payment'&&event.amountCents>due)throw new BusinessError(409,'El abono supera el saldo pendiente.');
 return {balanceCents:balance([...entries,event]),repeated:false};
}
module.exports={customer,balance,propose};
