const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
test('Migración 8 a 9, cupo concurrente, portada y propiedad de imágenes',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t,{version:8});
 const a='111111111111111111111111',b='222222222222222222222222';
 const data=name=>({filename:name+'.png',path:'/img/up/'+name+'.png',originalname:name+'.png',mimetype:'image/png',size:10});
 for(const [id,name] of [[a,'A'],[b,'B']]){const p=data(name);await db.query("INSERT INTO catalog(id,title,description,filename,path,originalname,mimetype,size) VALUES($1,$2,'Modelo',$3,$4,$5,$6,$7)",[id,name,p.filename,p.path,p.originalname,p.mimetype,p.size]);}
 const sql=await fs.readFile(path.join(__dirname,'../db/009-product-gallery.sql'),'utf8');await db.query(sql);await db.query(sql);await db.query(await fs.readFile(path.join(__dirname,'../db/010-product-lifecycle.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/011-stock-reservations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/012-order-reservations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/013-order-item-allocations.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/014-order-ready.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/015-pos-payments.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/016-pos-discounts.sql'),'utf8'));await db();
 const g=require('../src/repositories/gallery'),{images}=require('../src/repositories');
 assert.equal((await images.byId(a)).path,data('A').path);assert.equal((await images.byId(a)).galleryCount,0);
 const settled=await Promise.allSettled(Array.from({length:6},(_,i)=>g.add(a,data('extra'+i))));
 assert.equal(settled.filter(x=>x.status==='fulfilled').length,5);assert.equal(settled.filter(x=>x.status==='rejected'&&x.reason.status===409).length,1);
 const photo=(await g.list(a))[0];assert.equal((await images.byId(a)).galleryCount,5);
 await assert.rejects(g.change(b,{operation:'primary',imageId:photo.id}),e=>e.status===404);
 await assert.rejects(images.remove(a),e=>e.status===409);
 await g.change(a,{operation:'primary',imageId:photo.id});assert.equal((await images.byId(a)).filename,photo.filename);assert.equal((await g.list(a))[0].filename,'A.png');
 await assert.rejects(g.change(a,{operation:'delete',imageId:photo.id}),e=>e.status===400);
 await g.change(a,{operation:'delete',imageId:photo.id,confirm:'yes'});assert.equal((await g.list(a)).length,4);
 assert.equal((await images.byId(b)).filename,'B.png');
});
