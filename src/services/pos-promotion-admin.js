'use strict';
const db=require('../database');
const repo=require('../repositories/pos-promotions');
const {newId}=require('../repositories/common');
const {can}=require('../permissions');
const {BusinessError}=require('../errors/business-error');
const {validateRule}=require('./pos-promotions');
const identity=/^[0-9a-f]{24}$/;
function authorize(user){
 if(!can(user,'pos:discount')||typeof user.id!=='string'||!identity.test(user.id))throw new BusinessError(403,'Sólo administración puede gestionar promociones.');
}
function checkedId(id){
 if(typeof id!=='string'||!identity.test(id))throw new BusinessError(400,'Identificador inválido.');
 return id;
}
function ruleOf(id,input){
 if(!input||typeof input!=='object')throw new BusinessError(400,'Promoción inválida.');
 const r={id,name:input.name,scope:input.scope,target:input.target,bps:input.bps,priority:input.priority,enabled:input.enabled,startsAt:input.startsAt,endsAt:input.endsAt};
 try{return validateRule(r);}catch{throw new BusinessError(400,'Regla de promoción inválida.');}
}
async function available(user){authorize(user);return repo.ready();}
async function options(user,q='',selected=null){
 authorize(user);
 if(typeof q!=='string'||q.length>100)throw new BusinessError(400,'Búsqueda inválida.');
 return repo.targets(db,q.trim(),selected);
}
async function list(user){authorize(user);return repo.current();}
async function history(user,id){authorize(user);return repo.history(db,checkedId(id));}
async function save(user,{id=null,expectedRevision=0,rule}={}){
 authorize(user);
 if(!Number.isInteger(expectedRevision)||expectedRevision<0||expectedRevision>=2147483647||(id===null&&expectedRevision!==0)||(id!==null&&expectedRevision===0))
  throw new BusinessError(400,'Revisión inválida.');
 const r=ruleOf(id===null?newId():checkedId(id),rule);
 return db.transaction(async c=>{
  await repo.lock(c);
  const prior=await repo.latest(c,r.id);
  if(id!==null&&!prior)throw new BusinessError(404,'Promoción no encontrada.');
  if((prior?.revision??0)!==expectedRevision)throw new BusinessError(409,'La promoción cambió. Recarga antes de guardar.');
  if(!prior&&(await repo.current(c)).length>=1000)throw new BusinessError(409,'Límite de promociones alcanzado.');
  if(r.scope!=='all'&&!(await repo.targetExists(c,r.scope,r.target))&&
   !(prior&&!r.enabled&&prior.scope===r.scope&&prior.target===r.target))
   throw new BusinessError(409,'El objetivo no existe o está archivado. Selecciona otro objetivo o desactiva la regla.');
  return repo.append(c,r,expectedRevision+1,user.id);
 });
}
module.exports={available,options,list,history,save};
