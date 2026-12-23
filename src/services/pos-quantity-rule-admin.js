'use strict';
// Servicio candidato: sólo accesible con esquema 18 en laboratorio.
const db=require('../database');
const repo=require('../repositories/pos-quantity-rules');
const {newId}=require('../repositories/common');
const {can}=require('../permissions');
const {BusinessError}=require('../errors/business-error');
const {validateRule}=require('./pos-promotions');
const {validateQuantityRule}=require('./pos-quantity-promotions');
const identity=/^[0-9a-f]{24}$/;
const validId=id=>typeof id==='string'&&identity.test(id);
function authorize(user){
 if(!can(user,'pos:discount')||!validId(user.id))throw new BusinessError(403,'Sólo administración puede gestionar promociones.');
}
function normalizeRule(id,input){
 const invalid=()=>new BusinessError(400,'Regla de promoción inválida.');
 if(!input||!validId(id))throw invalid();
 const {kind,groupQty=null,payQty=null}=input;
 if(!['percent','bundle','nth','volume'].includes(kind))throw invalid();
 const bps=kind==='bundle'?10000:input.bps;
 try{
  if(kind==='percent'){if(groupQty!==null||payQty!==null)throw invalid();}
  else if(kind==='bundle'){if(input.bps!==undefined&&input.bps!==10000)throw invalid();validateQuantityRule({kind,buy:groupQty,pay:payQty});}
  else {if(payQty!==null)throw invalid();validateQuantityRule(kind==='nth'?{kind,every:groupQty,bps}:{kind,minimum:groupQty,bps});}
  const r=validateRule({id,name:input.name,scope:input.scope,target:input.target,bps,priority:input.priority,enabled:input.enabled,startsAt:input.startsAt,endsAt:input.endsAt});
  return {...r,kind,groupQty,payQty};
 }catch{throw invalid();}
}
async function checkReady(c){if(!(await repo.ready(c)))throw new BusinessError(409,'El esquema de promociones por cantidad aún no está habilitado.');}
async function available(user){authorize(user);return repo.ready();}
async function list(user){authorize(user);await checkReady(db);return repo.current();}
async function history(user,id){
 authorize(user);if(!validId(id))throw new BusinessError(400,'Identificador inválido.');
 await checkReady(db);return repo.history(db,id);
}
async function save(user,{id=null,expectedRevision=0,rule}={}){
 authorize(user);
 if(!Number.isInteger(expectedRevision)||expectedRevision<0||expectedRevision>=2147483647||(id===null?expectedRevision!==0:!validId(id)||expectedRevision===0))throw new BusinessError(400,'Revisión inválida.');
 const r=normalizeRule(id===null?newId():id,rule);
 return db.transaction(async c=>{
  await checkReady(c);await repo.lock(c);
  const prior=await repo.latest(c,r.id);
  if(id!==null&&!prior)throw new BusinessError(404,'Promoción no encontrada.');
  if((prior?.revision??0)!==expectedRevision)throw new BusinessError(409,'La promoción cambió. Recarga antes de guardar.');
  if(!prior&&(await repo.current(c)).length>=1000)throw new BusinessError(409,'Límite de promociones alcanzado.');
  if(r.scope!=='all'&&!(await repo.targetExists(c,r.scope,r.target))&&!(prior&&!r.enabled&&prior.scope===r.scope&&prior.target===r.target))
   throw new BusinessError(409,'El objetivo no existe o está archivado.');
  return repo.append(c,r,expectedRevision+1,user.id);
 });
}
module.exports={normalizeRule,available,list,history,save};
