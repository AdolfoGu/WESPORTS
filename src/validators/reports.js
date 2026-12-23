const {BusinessError}=require('../errors/business-error');
const {localDay}=require('../services/dashboard');
const bad=()=>{throw new BusinessError(400,'Filtros inválidos. Selecciona un intervalo de hasta 366 días y valores permitidos.');};
function date(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01'||value>'2100-12-31')bad();
 const ms=Date.parse(value+'T00:00:00Z');
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==value)bad();
 return ms;
}
function filters(q,now=new Date()){
 const today=localDay(now);
 const from=q.from===undefined?new Date(Date.parse(today+'T00:00:00Z')-29*86400000).toISOString().slice(0,10):q.from;
 const to=q.to===undefined?today:q.to;
 const start=date(from),end=date(to);
 if(end<start||end-start>365*86400000)bad();
 const type=q.type??'sales',status=q.status??'all',model=q.model??'',format=q.format??'html';
 if(!['sales','movements'].includes(type)||!['all','confirmed','cancelled'].includes(status)||!['html','xlsx','csv','print'].includes(format)||typeof model!=='string'||model.length>100||/[\x00-\x1f\x7f]/.test(model))bad();
 if(type==='movements'&&status!=='all')bad();
 return {from,to,type,status,model:model.trim(),format};
}
module.exports={filters,date};
