const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
test('Migración 9 a 10 conserva datos y archiva/restituye sin modificar referencias',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t,{version:9}),id='111111111111111111111111',variant='222222222222222222222222',stock='333333333333333333333333';
 await db.query("INSERT INTO catalog(id,title,description,filename,path,originalname,mimetype,size) VALUES($1,'ARCH','Modelo','a.png','/img/up/a.png','a.png','image/png',0)",[id]);
 await db.query("INSERT INTO product_variants(id,product_id,sku) VALUES($1,$2,'ARCH-M')",[variant,id]);
 await db.query("INSERT INTO inventory(id,codigo,descripcion,cantidad,variant_id) VALUES($1,'ARCH-M','Modelo',5,$2)",[stock,variant]);
 const sql=await fs.readFile(path.join(__dirname,'../db/010-product-lifecycle.sql'),'utf8');await db.query(sql);await db.query(sql);await db.query(await fs.readFile(path.join(__dirname,'../db/011-stock-reservations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/012-order-reservations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/013-order-item-allocations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/014-order-ready.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/015-pos-payments.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/016-pos-discounts.sql'),'utf8'));await db();
 const {images,inventory}=require('../src/repositories'),v=require('../src/repositories/variants'),g=require('../src/repositories/gallery');
 const first=await images.byId(id);assert.equal(first.archivedAt,null);assert.equal(first.variantCount,1);
 const archived=await images.setArchived(id,true);assert.ok(archived.archivedAt);
 assert.equal(+(await images.setArchived(id,true)).archivedAt,+archived.archivedAt);
 assert.equal((await images.all('active')).length,0);assert.equal((await images.all('archived')).length,1);
 assert.equal((await inventory.byId(stock)).cantidad,5);assert.equal((await images.byId(id)).path,first.path);
 await assert.rejects(images.edit(id,'ARCH','Nuevo'),e=>e.status===409);
 await assert.rejects(images.remove(id),e=>e.status===409);
 await assert.rejects(v.change(id,{action:'create',sku:'ARCH-2',size:'G'}),e=>e.status===409);
 await assert.rejects(g.add(id,{filename:'b.png',path:'/img/up/b.png',originalname:'b.png',mimetype:'image/png',size:0}),e=>e.status===409);
 await images.setArchived(id,false);assert.equal((await images.all('active')).length,1);assert.equal((await inventory.byId(stock)).cantidad,5);
});
