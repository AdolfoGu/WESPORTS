const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {variantData}=require('../src/validators/variant');
test('SKU y código de barras conservan ceros y validan formato',()=>{
 assert.deepEqual(variantData({sku:' A-01 ',barcode:'00123456'}),{sku:'A-01',size:null,color:null,barcode:'00123456'});
 for(const data of [{sku:''},{sku:'a b'},{sku:'A',barcode:'abc'},{sku:'A',color:'x\nz'}])assert.throws(()=>variantData(data),e=>e.status===400);
});
test('Migración 6 a 7 conserva inventario y protege variantes',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t,{version:6});
 const product='111111111111111111111111',other='222222222222222222222222',stock='333333333333333333333333';
 for(const [id,code] of [[product,'P-1'],[other,'P-2']])await db.query("INSERT INTO catalog(id,title,description,filename,path,originalname,mimetype,size) VALUES($1,$2,'Modelo',$3,$3,$3,'image/png',0)",[id,code,code+'.png']);
 await db.query("INSERT INTO inventory(id,codigo,descripcion,cantidad) VALUES($1,'P-1','Modelo',7)",[stock]);
 const sql=await fs.readFile(path.join(__dirname,'../db/007-product-variants.sql'),'utf8');await db.query(sql);await db.query(sql);await db.query(await fs.readFile(path.join(__dirname,'../db/008-variant-inventory.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/009-product-gallery.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/010-product-lifecycle.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/011-stock-reservations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/012-order-reservations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/013-order-item-allocations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/014-order-ready.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/015-pos-payments.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/016-pos-discounts.sql'),'utf8'));await db();
 const v=require('../src/repositories/variants'),{images,inventory}=require('../src/repositories');
 const one=await v.change(product,{action:'create',sku:'P-M',size:'M',color:'Verde',barcode:'001234567890'});
 await assert.rejects(v.change(other,{action:'create',sku:'p-m'}),e=>e.status===409);
 await assert.rejects(v.change(product,{action:'create',sku:'P-ALT',size:'m',color:'verde'}),e=>e.status===409);
 await assert.rejects(v.change(other,{action:'create',sku:'P-OTHER',barcode:'001234567890'}),e=>e.status===409);
 await assert.rejects(v.change(other,{action:'edit',variantId:one.id,sku:'OTHER'}),e=>e.status===404);
 await assert.rejects(images.remove(product),e=>e.status===409);
 assert.equal((await inventory.byId(stock)).cantidad,7);assert.equal((await images.byId(product)).variantCount,1);
 await v.change(product,{action:'delete',variantId:one.id,confirm:'yes'});assert.equal((await v.list(product)).length,0);
});

test('Variantes iniciales opcionales y campos planos limitados',()=>{
 const {initialVariants}=require('../src/validators/variant');
 assert.deepEqual(initialVariants({initialVariant0_sku:'',initialVariant0_size:''}),[]);
 assert.deepEqual(initialVariants({initialVariant2_sku:'SKU-2',initialVariant2_size:'M',initialVariant0_sku:'SKU-0'}).map(v=>v.sku),['SKU-0','SKU-2']);
 for(const body of [{initialVariant0_size:'M'},{initialVariant10_sku:'X'},{initialVariant0_sku:['A','B']}])assert.throws(()=>initialVariants(body),e=>e.status===400);
});
