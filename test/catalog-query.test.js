const test=require('node:test'),assert=require('node:assert/strict');
const {catalogQuery,catalogHref}=require('../src/validators/catalog-query');
test('Parámetros acotados, listas permitidas y URL segura',()=>{
 assert.deepEqual(catalogQuery({estado:['all'],q:{x:'y'},orden:'DROP TABLE',vista:'bad',limite:'100000',pagina:'-2'}),{state:'active',q:'',category:'',brand:'',sort:'code',view:'cards',size:12,page:1});
 const f=catalogQuery({estado:'archived',q:' a&b ',categoria:'<x>',vista:'table',limite:'24',pagina:'3'});
 const u=new URL(catalogHref(f,{page:2}),'http://localhost');assert.equal(u.pathname,'/catalogo');assert.equal(u.searchParams.get('q'),'a&b');assert.equal(u.searchParams.get('categoria'),'<x>');assert.equal(u.searchParams.get('pagina'),'2');assert.equal(u.searchParams.get('vista'),'table');assert.equal(catalogHref(catalogQuery()),'/catalogo');
 assert.equal(catalogQuery({q:'a'.repeat(300)}).q.length,120);
});
test('Filtros PostgreSQL, variantes, orden y páginas sin duplicados',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t),{images,newId}=require('../src/repositories');
 await db.query("INSERT INTO product_categories(name) VALUES('Ropa'),('Otros')");await db.query("INSERT INTO product_brands(name) VALUES('Marca'),('Otra')");
 const ids=[];
 for(let i=1;i<=29;i++){const n=String(i).padStart(2,'0'),id=newId();ids.push(id);
  await db.query("INSERT INTO catalog(id,title,description,filename,path,originalname,mimetype,size,product_name,category,brand) VALUES($1,$2,'Prueba',$3,$4,$3,'image/png',0,$5,$6,$7)",[id,'P-'+n,'p'+n+'.png','/img/up/p'+n+'.png',i===1?'México':'Producto '+n,i<=25?'Ropa':'Otros',i<=27?'Marca':'Otra']);
 }
 await db.query("INSERT INTO product_variants(id,product_id,sku,barcode) VALUES($1,$2,'SKU-UNICO','001234567890')",[newId(),ids[24]]);
 await images.setArchived(ids[0],true);
 const run=q=>images.page(catalogQuery(q));
 const first=await run({categoria:'Ropa',marca:'Marca'}),second=await run({categoria:'Ropa',marca:'Marca',pagina:'2'});
 assert.equal(first.total,24);assert.equal(first.records.length,12);assert.equal(second.records.length,12);assert.equal(new Set([...first.records,...second.records].map(x=>x.id)).size,24);
 assert.equal((await run({pagina:'999999999'})).page,3);assert.equal((await run({limite:'48'})).records.length,28);
 assert.equal((await run({q:'mexico'})).total,0);assert.equal((await run({q:'mexico',estado:'archived'})).records[0].id,ids[0]);
 for(const q of ['sku-unico','001234567890'])assert.equal((await run({q})).records[0].id,ids[24]);
 assert.equal((await run({orden:'code-desc'})).records[0].title,'P-29');
 for(const q of ['%',"' OR 1=1 --",'_'])assert.equal((await run({q})).total,0);
 assert.equal((await run({q:'sku-unico',categoria:'Otros'})).total,0);
});
