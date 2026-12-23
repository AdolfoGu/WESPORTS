const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{randomBytes}=require('node:crypto');
const {discount,netPrice}=require('../src/services/pos-discounts');
const admin={id:'1'.repeat(24),role:'admin'};
test('POS descuento manual: autorización, motivo, límites y redondeo por unidad',()=>{
 assert.deepEqual(discount(admin,{}),{bps:0,reason:null});
 assert.deepEqual(discount(admin,{discountPercent:'10.25',discountReason:'  Promoción  '}),{bps:1025,reason:'Promoción'});
 assert.equal(netPrice(12555,1000),11300);assert.equal(netPrice(99,1000),89);
 assert.equal(netPrice(1,5000),1);assert.equal(netPrice(100,10000),0);
 for(const raw of ['-1','101','1.001','1e1','1,5',' 1',10])assert.throws(()=>discount(admin,{discountPercent:raw,discountReason:'Prueba'}),{status:400});
 assert.throws(()=>discount(admin,{discountPercent:'10'}),{status:400});
 assert.throws(()=>discount({...admin,role:'ventas'},{discountPercent:'10',discountReason:'Prueba'}),{status:403});
});
test('Migración 15 a 16 conserva operación pagada y es repetible',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t,{version:15});
 const {inventory,newId}=require('../src/repositories');
 const {registerSale}=require('../src/services/sales');
 await db.query("INSERT INTO users(id,name,puesto,email,password_hash,role) VALUES($1,'Test','CI','previo@example.test','test','admin')",[admin.id]);
 const s=await inventory.create({codigo:'LEGACY-POS',descripcion:'Test',cantidad:3,priceCents:10000});
 const sale=await registerSale({stockId:s.id,userId:admin.id,requestId:newId(),amount:'1',revision:String(s.stockRevision)});
 const rid=newId();
 await db.transaction(async c=>{
  await c.query('INSERT INTO pos_receipts(id,user_id,registered_at,total_cents,cash_received_cents,card_cents,transfer_cents,change_cents) VALUES($1,$2,now(),10000,10000,0,0,0)',[rid,admin.id]);
  await c.query('INSERT INTO pos_receipt_lines(receipt_id,sale_id) VALUES($1,$2)',[rid,sale.sale.id]);
 });
 const old=(await db.query('SELECT * FROM sales')).rows;
 await assert.rejects(db(),/016-pos-discounts/);
 const sql=await fs.readFile(path.join(__dirname,'../db/016-pos-discounts.sql'),'utf8');
 await db.query(sql);await db.query(sql);await db();
 assert.deepEqual((await db.query('SELECT * FROM sales')).rows,old);
 const detail=await require('../src/repositories/pos-receipts').detail(rid,admin.id);
 assert.equal(detail.total,10000);assert.equal(detail.discountBps,0);assert.equal(detail.discountReason,null);assert.equal(detail.lines[0].originalPrice,10000);
 assert.equal((await inventory.byId(s.id)).cantidad,2);
});
test('POS PostgreSQL: descuento real, pago neto, precio original, reintentos e integridad',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 process.env.SESSION_SECRET=randomBytes(48).toString('hex');
 const db=await require('./helpers/postgres').setup(t);
 const {images,inventory,sales}=require('../src/repositories');
 const {view,mutate}=require('../src/services/pos');
 const {signQuote,checkout}=require('../src/services/pos-checkout');
 const receipts=require('../src/repositories/pos-receipts');
 await db.query("INSERT INTO users(id,name,puesto,email,password_hash,role) VALUES($1,'Test','CI','descuento@example.test','test','admin')",[admin.id]);
 const stocks=[];
 for(const [code,price] of [['DESC-A',12555],['DESC-B',99]]){
  await images.create({title:code,description:'Test',filename:code+'.png',path:'/uploads/'+code+'.png',originalname:'test.png',mimetype:'image/png',size:1});
  stocks.push(await inventory.create({codigo:code,descripcion:'Test',cantidad:5,priceCents:price,costCents:20}));
 }
 const [a,b]=stocks;
 let saved=await mutate(admin,null,{action:'add',stockId:a.id,amount:'2'});
 saved=await mutate(admin,saved,{action:'add',stockId:b.id,amount:'3'});
 const token=signQuote(admin,saved,await view(admin,saved,''));assert.ok(token);
 const pay={cash:'100',card:'150',discountPercent:'10',discountReason:'Promoción de prueba'};
 await assert.rejects(checkout({...admin,role:'ventas'},saved,token,pay),{status:403});
 await assert.rejects(checkout(admin,saved,token,{...pay,cash:'1'}),{status:400});
 assert.equal((await inventory.byId(a.id)).cantidad,5);
 const result=await checkout(admin,saved,token,pay);assert.equal(result.total,22867n);assert.equal(result.payment.change,2133);
 const r=await receipts.detail(saved.cartId,admin.id);
 assert.equal(r.discountBps,1000);assert.equal(r.discountReason,pay.discountReason);assert.equal(r.total,22867);
 assert.deepEqual(r.lines.map(l=>[l.code,l.qty,l.originalPrice,l.price]),[['DESC-A',2,12555,11300],['DESC-B',3,99,89]]);
 assert.equal((await inventory.byId(a.id)).priceCents,12555);assert.equal((await inventory.byId(a.id)).cantidad,3);
 assert.equal((await inventory.byId(b.id)).priceCents,99);assert.equal((await inventory.byId(b.id)).cantidad,2);
 assert.equal((await checkout(admin,null,token,pay)).repeated,true);
 await assert.rejects(checkout(admin,null,token,{...pay,discountReason:'Otro motivo'}),{status:409});
 const list=await sales.all(admin.id);assert.equal(list.length,2);
 assert.equal((await require('../src/repositories/integrity').auditIntegrity()).critical,0);
});
