const test=require('node:test'),assert=require('node:assert/strict');
const {inventoryQuery,inventoryHref}=require('../src/validators/inventory-query');
test('Filtros de inventario acotados y enlaces seguros',()=>{
 assert.deepEqual(inventoryQuery({estado:['active'],stock:'invalid',orden:'DROP',limite:'999',pagina:'-1',q:{x:'y'}}),{product:'',view:'table',q:'',category:'',brand:'',size:12,page:1,stock:'all',state:'all',sort:'code'});
 const f=inventoryQuery({q:'A&B',estado:'archived',stock:'low',limite:'24',pagina:'2'});
 const u=new URL(inventoryHref(f,{page:3}),'http://localhost');assert.equal(u.pathname,'/inventario');assert.equal(u.searchParams.get('q'),'A&B');assert.equal(u.searchParams.get('stock'),'low');assert.equal(u.searchParams.get('pagina'),'3');
});
test('Inventario paginado conserva huérfanos, variantes, métricas globales y estado',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t),{images,inventory,newId}=require('../src/repositories');
 await db.query("INSERT INTO product_categories(name) VALUES('Ropa')");await db.query("INSERT INTO product_brands(name) VALUES('Marca')");
 const p=newId(),v=newId();
 await db.query("INSERT INTO catalog(id,title,description,filename,path,originalname,mimetype,size,product_name,category,brand) VALUES($1,'P','Modelo','a.png','/img/up/a.png','a.png','image/png',0,'México','Ropa','Marca')",[p]);
 await db.query("INSERT INTO product_variants(id,product_id,sku,size_label,color_label,barcode) VALUES($1,$2,'P-M','M','Verde','001234567890')",[v,p]);
 await inventory.create({codigo:'P',descripcion:'Base',cantidad:0});
 await inventory.create({codigo:'P-M',descripcion:'Variante',cantidad:5,variantId:v});
 for(let i=0;i<13;i++)await inventory.create({codigo:'H-'+String(i).padStart(2,'0'),descripcion:'Histórico',cantidad:8});
 const run=q=>inventory.page(inventoryQuery(q));
 const first=await run({}),second=await run({pagina:'2'});assert.equal(first.total,15);assert.equal(first.records.length,12);assert.equal(second.records.length,3);assert.equal(new Set([...first.records,...second.records].map(x=>x.id)).size,15);
 assert.deepEqual(first.metrics,{total:15,empty:1,low:1,physical:'109',reserved:'0',available:'109'});
 assert.equal((await run({stock:'empty'})).records[0].codigo,'P');
 assert.equal((await run({stock:'low',categoria:'Ropa',marca:'Marca'})).records[0].codigo,'P-M');
 assert.equal((await run({stock:'available'})).total,13);assert.equal((await run({estado:'unlinked'})).total,13);
 for(const q of ['001234567890','verde'])assert.equal((await run({q})).records[0].codigo,'P-M');
 assert.equal((await run({q:'mexico'})).total,2);
 assert.equal((await run({producto:'P'})).total,2);assert.equal((await run({producto:'H-01'})).total,0);assert.equal(inventoryQuery({vista:'cards'}).view,'cards');
 assert.equal((await run({q:"' OR 1=1 --"})).total,0);
 await images.setArchived(p,true);assert.equal((await run({estado:'archived'})).total,2);assert.equal((await run({estado:'active'})).total,0);
 assert.deepEqual((await run({stock:'empty'})).metrics,first.metrics);
});
