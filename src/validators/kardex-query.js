const {validId}=require('./identity'),{BusinessError}=require('../errors/business-error');
function kardexQuery(query={}){
 if(!validId(query.registro))throw new BusinessError(400,'Identificador de inventario inválido.');
 return {id:query.registro.toLowerCase(),type:['all','physical','reservation'].includes(query.tipo)?query.tipo:'all',page:typeof query.pagina==='string'&&/^\d{1,9}$/.test(query.pagina)?Math.max(1,Number(query.pagina)):1,size:25};
}
function kardexHref(f,changes={}){
 const q={...f,...changes},p=new URLSearchParams({registro:q.id});
 if(q.type!=='all')p.set('tipo',q.type);if(q.page!==1)p.set('pagina',String(q.page));
 return '/movimientos?'+p.toString();
}
module.exports={kardexQuery,kardexHref};
