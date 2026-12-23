const {catalogQuery}=require('./catalog-query');
function inventoryQuery(query={}){
 const f=catalogQuery(query);
 return {product:typeof query.producto==='string'?query.producto.trim().slice(0,100):'',view:query.vista==='cards'?'cards':'table',q:f.q,category:f.category,brand:f.brand,size:f.size,page:f.page,stock:['all','available','low','empty','reserved'].includes(query.stock)?query.stock:'all',state:['all','active','archived','unlinked'].includes(query.estado)?query.estado:'all',sort:['code','code-desc','qty-asc','qty-desc'].includes(query.orden)?query.orden:'code'};
}
function inventoryHref(filters,overrides={}){
 const f={...filters,...overrides},p=new URLSearchParams();
 for(const [key,value,def] of [['producto',f.product||'',''],['vista',f.view||'table','table'],['q',f.q,''],['categoria',f.category,''],['marca',f.brand,''],['stock',f.stock,'all'],['estado',f.state,'all'],['orden',f.sort,'code'],['limite',String(f.size),'12'],['pagina',String(f.page),'1']])if(value!==def)p.set(key,value);
 return '/inventario'+(p.size?'?'+p.toString():'');
}
module.exports={inventoryQuery,inventoryHref};
