const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {productMetadata}=require('../src/validators/product');
test('Metadatos opcionales: ausencia, limpieza, límites y tipos',()=>{
 assert.deepEqual(productMetadata({}),{productName:undefined,category:undefined,brand:undefined});
 assert.deepEqual(productMetadata({productName:'  Playera  ',category:'',brand:' Marca '}),{productName:'Playera',category:null,brand:'Marca'});
 for(const brand of [{},['Marca'],'x'.repeat(101),'a\nb','\0'])assert.throws(()=>productMetadata({brand}),e=>e.status===400);
});
test('Migración 4 a 5 repetible conserva catálogo, imagen e inventario',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t,{version:4});
 const id='111111111111111111111111',stock='222222222222222222222222';
 await db.query("INSERT INTO catalog(id,title,description,filename,path,originalname,mimetype,size) VALUES($1,'LEGACY','Modelo','legacy.png','/img/up/legacy.png','legacy.png','image/png',0)",[id]);
 await db.query("INSERT INTO inventory(id,codigo,descripcion,cantidad) VALUES($1,'LEGACY','Modelo',7)",[stock]);
 const sql=await fs.readFile(path.join(__dirname,'../db/005-product-metadata.sql'),'utf8');await db.query(sql);await db.query(sql);await db.query(await fs.readFile(path.join(__dirname,'../db/006-classifications.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/007-product-variants.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/008-variant-inventory.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/009-product-gallery.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/010-product-lifecycle.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/011-stock-reservations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/012-order-reservations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/013-order-item-allocations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/014-order-ready.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/015-pos-payments.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/016-pos-discounts.sql'),'utf8'));await db();
 const {images,inventory}=require('../src/repositories');
 let image=await images.byId(id);assert.equal(image.title,'LEGACY');assert.equal(image.productName,null);assert.equal(image.filename,'legacy.png');assert.equal(image.hasInventory,true);
 await db.query("INSERT INTO product_categories(name) VALUES('Ropa')");await db.query("INSERT INTO product_brands(name) VALUES('Marca')");
 await images.edit(id,'LEGACY','Nueva descripción',{productName:'Nombre',category:'Ropa',brand:'Marca'});
 image=await images.byId(id);assert.equal(image.category,'Ropa');assert.equal(image.productName,'Nombre');assert.equal((await inventory.byId(stock)).cantidad,7);
 await assert.rejects(images.remove(id),e=>e.status===409);
});

test('Migración 5 a 6 consolida grafías, mantiene referencias y restringe bajas',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t,{version:5});
 for(const [id,code,category,brand] of [['111111111111111111111111','A','Ropa','Adidas'],['222222222222222222222222','B','ropa','ADIDAS']]){
  await db.query("INSERT INTO catalog(id,title,description,filename,path,originalname,mimetype,size,category,brand) VALUES($1,$2,'Modelo',$3,$3,$3,'image/png',0,$4,$5)",[id,code,code+'.png',category,brand]);
 }
 const sql=await fs.readFile(path.join(__dirname,'../db/006-classifications.sql'),'utf8');await db.query(sql);await db.query(sql);await db.query(await fs.readFile(path.join(__dirname,'../db/007-product-variants.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/008-variant-inventory.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/009-product-gallery.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/010-product-lifecycle.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/011-stock-reservations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/012-order-reservations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/013-order-item-allocations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/014-order-ready.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/015-pos-payments.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/016-pos-discounts.sql'),'utf8'));await db();
 const classes=require('../src/repositories/classifications');
 const all=await classes.all();assert.equal(all.categories.length,1);assert.equal(all.brands.length,1);assert.equal(all.categories[0].used,2);
 await assert.rejects(classes.change({kind:'category',action:'create',value:'ROPA'}),e=>e.status===409);
 await assert.rejects(classes.change({kind:'brand',action:'delete',original:all.brands[0].name}),e=>e.status===409);
 await classes.change({kind:'category',action:'rename',original:all.categories[0].name,value:'Deportes'});
 assert.equal((await db.query("SELECT count(*) AS n FROM catalog WHERE category='Deportes'")).rows[0].n,2);
 await classes.change({kind:'brand',action:'create',value:'Libre'});
 await classes.change({kind:'brand',action:'delete',original:'Libre'});
 await assert.rejects(classes.resolve('brand','Libre'),e=>e.status===409);
});
