const test=require('node:test'),assert=require('node:assert/strict');
const {initialStock}=require('../src/validators/initial-stock');
test('Inventario inicial distingue vacío y cero, valida permiso y variante',()=>{
 assert.deepEqual(initialStock({initialBase_qty:''},[],true),[]);
 assert.deepEqual(initialStock({initialBase_qty:'0',initialBase_price:'0'},[],true),[{sku:null,cantidad:0,minStock:5,priceCents:0,costCents:null}]);
 for(const [body,variants,allowed,status] of [[{initialBase_qty:'1'},[],false,403],[{initialBase_qty:'1'},[{sku:'A'}],true,400],[{initialStock0_qty:'1'},[],true,400],[{initialBase_price:'10'},[],true,400],[{initialStock10_qty:'1'},[],true,400]])assert.throws(()=>initialStock(body,variants,allowed),e=>e.status===status);
 assert.equal(initialStock({initialVariant0_sku:'A',initialStock0_qty:'2',initialStock0_cost:'12.50'},[{sku:'A'}],true)[0].costCents,1250);
});
test('Alta integrada guarda producto, variantes y stock o revierte todo',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t),{images,inventory}=require('../src/repositories');
 const data=title=>({title,description:'Prueba',filename:title+'.png',path:'/img/up/'+title+'.png',originalname:title+'.png',mimetype:'image/png',size:0});
 const entry=(sku,size)=>({sku,size,color:null,barcode:null});
 const stock=(sku,cantidad)=>({sku,cantidad,minStock:2,priceCents:20000,costCents:10000});
 const p=await images.createWithVariants(data('ALTA'),[entry('ALTA-M','M'),entry('ALTA-G','G')],[stock('ALTA-M',4),stock('ALTA-G',6)]);
 const records=await inventory.all();assert.equal(records.length,2);assert.equal(records.reduce((n,x)=>n+x.cantidad,0),10);assert.ok(records.every(x=>x.variantId&&x.productCode==='ALTA'));
 assert.equal((await images.byId(p.id)).variantCount,2);assert.equal((await db.query("SELECT count(*) AS n FROM inventory_movements WHERE reason='Alta integrada de producto'")).rows[0].n,2);
 await inventory.create({codigo:'COLISION',descripcion:'Histórico',cantidad:1});
 await assert.rejects(images.createWithVariants(data('FALLA'),[entry('FALLA-M','M'),entry('COLISION','G')],[stock('FALLA-M',4),stock('COLISION',3)]),e=>e.status===409);
 assert.equal(await images.byTitle('FALLA'),null);assert.equal((await inventory.all()).length,3);
 await assert.rejects(images.createWithVariants(data('COLISION'),[],[stock(null,2)]),e=>e.status===409);
 assert.equal(await images.byTitle('COLISION'),null);
 const simple=await images.createWithVariants(data('SIMPLE'),[],[stock(null,0)]);assert.ok(simple);assert.equal((await inventory.all()).find(x=>x.codigo==='SIMPLE').cantidad,0);
});
