const one=(value,allowed,fallback)=>typeof value==='string'&&allowed.includes(value)?value:fallback;
const clean=(value,max)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,max):'';
function catalogQuery(query={}){
 const raw=typeof query.pagina==='string'&&/^\d{1,9}$/.test(query.pagina)?Number(query.pagina):1;
 return {state:one(query.estado,['active','archived','all'],'active'),q:clean(query.q,120),category:clean(query.categoria,100),brand:clean(query.marca,100),sort:one(query.orden,['code','code-desc','name','newest'],'code'),view:one(query.vista,['cards','table'],'cards'),size:Number(one(query.limite,['12','24','48'],'12')),page:Math.max(1,raw)};
}
function catalogHref(filters,overrides={}){
 const f={...filters,...overrides},p=new URLSearchParams();
 if(f.state!=='active')p.set('estado',f.state);
 if(f.q)p.set('q',f.q);if(f.category)p.set('categoria',f.category);if(f.brand)p.set('marca',f.brand);
 if(f.sort!=='code')p.set('orden',f.sort);if(f.view!=='cards')p.set('vista',f.view);if(f.size!==12)p.set('limite',String(f.size));if(f.page!==1)p.set('pagina',String(f.page));
 return '/catalogo'+(p.size?'?'+p.toString():'');
}
module.exports={catalogQuery,catalogHref};
