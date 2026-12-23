'use strict';
const {BusinessError}=require('../errors/business-error');
const invalid=()=>new BusinessError(400,'Revisa el porcentaje, vigencia, prioridad y objetivo de la promoción.');
const scopeNames={all:'Todos los productos',product:'Producto',sku:'SKU',brand:'Marca',category:'Categoría'};
const idPattern=/^[a-f0-9]{24}$/;
const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
// RFC3339 local con desplazamiento explícito; fechas futuras de operación en CDMX.
function parseDate(raw){
 if(typeof raw!=='string'||!/^20(?:2[3-9]|[3-9][0-9])-\d\d-\d\dT\d\d:\d\d$/.test(raw))throw invalid();
 const time=Date.parse(raw+':00-06:00');
 if(!Number.isFinite(time)||localDate(time)!==raw)throw invalid();
 return time;
}
function localDate(time){return new Date(time-6*60*60*1000).toISOString().slice(0,16);}
function parse(body){
 if(!body||typeof body.name!=='string'||typeof body.percent!=='string'||!/^\d{1,3}(?:\.\d{1,2})?$/.test(body.percent)||
 typeof body.priority!=='string'||!/^\d{1,4}$/.test(body.priority)||!['0','1'].includes(body.enabled)||
 typeof body.targetKey!=='string'||typeof body.revision!=='string'||!/^\d{1,10}$/.test(body.revision))throw invalid();
 const [whole,dec='']=body.percent.split('.'),bps=Number(whole)*100+Number(dec.padEnd(2,'0'));
 const parts=body.targetKey.split(':');let scope=parts[0],target=parts[1]??null;
 if(!Object.hasOwn(scopeNames,scope)||(scope==='all'?(parts.length!==1):(parts.length!==2||!(['product','sku'].includes(scope)?idPattern:uuidPattern).test(target))))throw invalid();
 const startsAt=parseDate(body.startsAt),endsAt=parseDate(body.endsAt),priority=Number(body.priority);
 if(bps<1||bps>10000||priority>1000||startsAt>=endsAt)throw invalid();
 return {expectedRevision:Number(body.revision),rule:{name:body.name.trim(),scope,target,bps,priority,enabled:body.enabled==='1',startsAt,endsAt}};
}
function state(rule,now=Date.now()){return !rule.enabled?'inactive':now<rule.startsAt?'scheduled':now>=rule.endsAt?'expired':'active';}
const stateNames={active:'Vigente',scheduled:'Programada',expired:'Vencida',inactive:'Inactiva'};
const kindNames=Object.freeze({percent:'Porcentual',bundle:'Lleva N, paga M',nth:'Cada N unidades',volume:'Por volumen'});
function parseTyped(body){
 const kind=body?.kind??'percent';
 if(!body||typeof kind!=='string'||!Object.hasOwn(kindNames,kind))throw invalid();
 const parsed=parse({...body,percent:kind==='bundle'?'100':body.percent});
 const positive=raw=>{
  if(typeof raw!=='string'||!/^\d{1,4}$/.test(raw))throw invalid();
  const n=Number(raw);if(n<1||n>1000)throw invalid();return n;
 };
 const groupQty=kind==='percent'?null:positive(body.groupQty);
 const payQty=kind==='bundle'?positive(body.payQty):null;
 if(groupQty!==null&&groupQty<2||payQty!==null&&payQty>=groupQty)throw invalid();
 return {...parsed,rule:{...parsed.rule,kind,groupQty,payQty}};
}
function describe(rule){
 const percent=(rule.bps/100).toFixed(2)+'%';
 switch(rule.kind){
  case 'bundle':return rule.groupQty+'x'+rule.payQty+' · lleva '+rule.groupQty+', paga '+rule.payQty;
  case 'nth':return 'Cada '+rule.groupQty+' unidades: '+percent+' en una';
  case 'volume':return 'Desde '+rule.groupQty+' unidades: '+percent+' en todas';
  default:return percent;
 }
}
module.exports={parse,parseTyped,describe,kindNames,localDate,state,stateNames,scopeNames};
