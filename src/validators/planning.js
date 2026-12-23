const {BusinessError}=require('../errors/business-error');
function bounded(v,def,min,max){if(v===undefined)return def;if(typeof v!=='string'||!/^\d{1,6}$/.test(v)||Number(v)<min||Number(v)>max)throw new BusinessError(400,'Parámetros de planificación inválidos.');return Number(v);}
function planningQuery(q={}){
 const scope=q.scope===undefined?'alerts':q.scope;
 if(!['alerts','all'].includes(scope)||q.q!==undefined&&typeof q.q!=='string')throw new BusinessError(400,'Filtro inválido.');
 const format=q.format===undefined?'html':q.format;
 if(!['html','xlsx','csv'].includes(format))throw new BusinessError(400,'Formato inválido.');
 return {format,q:(q.q||'').trim().slice(0,100),scope,lead:bounded(q.lead,7,1,90),buffer:bounded(q.buffer,3,0,90),page:bounded(q.page,1,1,999999)};
}
function planningHref(f,overrides={}){const p={...f,...overrides};return '/inventario/planificacion?'+new URLSearchParams({q:p.q,scope:p.scope,lead:String(p.lead),buffer:String(p.buffer),page:String(p.page),...(p.format&&p.format!=='html'?{format:p.format}:{})});}
module.exports={planningQuery,planningHref};
