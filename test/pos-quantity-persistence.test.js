'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{randomBytes}=require('node:crypto');
const {newId}=require('../src/repositories/common');
const service=require('../src/services/pos-quantity-rule-admin');
const {quoteQuantity}=require('../src/services/pos-quantity-promotions');
const admin={id:'1'.repeat(24),role:'admin'},seller={id:'2'.repeat(24),role:'ventas'};
const base=()=>({name:'Oferta',scope:'all',target:null,priority:0,enabled:true,startsAt:Date.now()-60000,endsAt:Date.now()+600000});
test('Reglas tipadas: parámetros exactos, permisos y compatibilidad porcentual',async()=>{
 const id=newId(),r=base();
 assert.equal(service.normalizeRule(id,{...r,kind:'bundle',groupQty:3,payQty:2}).bps,10000);
 assert.equal(service.normalizeRule(id,{...r,kind:'percent',bps:500}).groupQty,null);
 for(const rule of [{kind:'bundle',groupQty:3,payQty:3},{kind:'bundle',groupQty:3,payQty:2,bps:2000},{kind:'nth',groupQty:2,bps:5000,payQty:1},{kind:'volume',groupQty:1,bps:500},{kind:'percent',groupQty:2,bps:500}])
  assert.throws(()=>service.normalizeRule(id,{...r,...rule}),{status:400});
 await assert.rejects(service.list(seller),{status:403});
 await assert.rejects(service.save(seller,{rule:r}),{status:403});
});
test('Esquema 18 candidato: migración repetible, historial y segmentos exactos al COMMIT',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 process.env.SESSION_SECRET=randomBytes(48).toString('hex');
 const db=await require('./helpers/postgres').setup(t,{version:16});
 const {images,inventory}=require('../src/repositories');
 const legacyAdmin=require('../src/services/pos-promotion-admin');
 const tx=require('../src/repositories/stock-transactions');
 const movements=require('../src/repositories/movements');
 const {view,mutate}=require('../src/services/pos');
 const {signQuote,checkout}=require('../src/services/pos-checkout');
 for(const u of [admin,seller])await db.query('INSERT INTO users(id,name,puesto,email,password_hash,role) VALUES($1,$2,$2,$3,$4,$2)',[u.id,u.role,u.role+'@example.test','test']);
 const migrate=async name=>db.query(await fs.readFile(path.join(__dirname,'../db',name),'utf8'));
 await migrate('017-pos-promotions.sql');
 await assert.rejects(service.list(admin),{status:409});
 const controller=require('../src/controllers/pos-promotions');
 const submitted={name:'Oferta de prueba',kind:'bundle',groupQty:'3',payQty:'2',priority:'0',enabled:'1',targetKey:'all',revision:'0',startsAt:'2026-12-23T10:00',endsAt:'2026-12-31T23:59'};
 await assert.rejects(controller.save({user:admin,params:{},body:submitted},{}),{status:409});
 assert.equal((await db.query('SELECT count(*) AS n FROM pos_promotion_revisions')).rows[0].n,0);
 const model=await images.create({title:'QTY-A',description:'Test',filename:'qty.png',path:'/uploads/qty.png',originalname:'qty.png',mimetype:'image/png',size:1});
 const stock=await inventory.create({codigo:'QTY-A',descripcion:'Test',cantidad:30,priceCents:12555,costCents:1000});
 const oldRule=await legacyAdmin.save(admin,{rule:{...base(),bps:1000}});
 const saved=await mutate(seller,null,{action:'add',stockId:stock.id,amount:'1'});
 await checkout(seller,saved,signQuote(seller,saved,await view(seller,saved,'')),{cash:'113'});
 const historical=async()=>({sales:(await db.query('SELECT * FROM sales ORDER BY id')).rows,receipts:(await db.query('SELECT id,total_cents,discount_bps FROM pos_receipts ORDER BY id')).rows,lines:(await db.query('SELECT sale_id,receipt_id,original_price_cents,promotion_id,promotion_revision,promotion_bps FROM pos_receipt_lines ORDER BY sale_id')).rows});
 const before=await historical();
 await migrate('018-pos-quantity-promotions.sql');await migrate('018-pos-quantity-promotions.sql');
 assert.equal((await db.query('SELECT max(version) AS version FROM schema_version')).rows[0].version,18);
 await db();
 assert.deepEqual(await historical(),before);
 let redirect;
 await controller.save({user:admin,params:{},body:submitted,flash:()=>{}},{redirect:url=>{redirect=url;}});
 assert.match(redirect,/^\/pos\/promociones\/[a-f0-9]{24}$/);
 const savedByForm=(await service.list(admin)).find(r=>r.name===submitted.name);
 assert.equal(savedByForm.kind,'bundle');assert.equal(savedByForm.groupQty,3);assert.equal(savedByForm.payQty,2);
 const previous=(await service.history(admin,oldRule.id))[0];
 assert.equal(previous.kind,'percent');assert.equal(previous.bps,1000);
 const rule={...base(),kind:'bundle',scope:'product',target:model.id,groupQty:3,payQty:2};
 const promo=await service.save(admin,{rule});
 assert.equal(promo.revision,1);assert.equal(promo.bps,10000);
 await assert.rejects(service.save(admin,{id:promo.id,expectedRevision:2,rule}),{status:409});
 await assert.rejects(db.query("INSERT INTO pos_promotion_revisions(promotion_id,revision,name,scope,discount_bps,priority,enabled,starts_at,ends_at,actor_id,rule_kind,group_qty,pay_qty) VALUES($1,1,'X','all',10000,0,true,now(),now()+interval '1 hour',$2,'bundle',3,3)",[newId(),admin.id]),{code:'23514'});
 async function record(p,segments,{version=5}={}){
  const rid=newId(),now=new Date();
  return db.transaction(async c=>{
   const total=segments.reduce((n,s)=>n+s.qty*s.unitPriceCents,0);
   await c.query('INSERT INTO pos_receipts(id,user_id,registered_at,total_cents,cash_received_cents,card_cents,transfer_cents,change_cents,pricing_version) VALUES($1,$2,$3,$4,$4,0,0,0,$5)',[rid,seller.id,now,total,version]);
   await tx.lockStock(c,stock.id);
   for(const s of segments){
    const saleId=newId();
    await movements.context(c,{actor:seller.id,kind:'sale',saleId,reason:'Venta POS '+rid});
    await tx.subtract(c,stock.id,s.qty);
    await tx.insertSale(c,saleId,s.qty,'QTY-A','23/12/2026',seller.id,stock.id,now,s.unitPriceCents,1000);
    await c.query('INSERT INTO pos_receipt_lines(receipt_id,sale_id,original_price_cents,promotion_id,promotion_revision,promotion_bps,quantity_segment) VALUES($1,$2,12555,$3,$4,$5,$6)',[rid,saleId,p.id,p.revision,s.kind==='regular'?0:p.bps,s.kind]);
   }
   return rid;
  });
 }
 const q=quoteQuantity({qty:6,priceCents:12555},{kind:'bundle',buy:3,pay:2});
 const startStock=(await inventory.byId(stock.id)).cantidad;
 // Importe cuadra, pero regalar más unidades de las autorizadas debe fallar y revertir.
 await assert.rejects(record(promo,[{kind:'regular',qty:3,unitPriceCents:12555},{kind:'discounted',qty:3,unitPriceCents:0}]),{code:'23514'});
 await assert.rejects(record(promo,q.segments,{version:4}),{code:'23514'});
 assert.equal((await inventory.byId(stock.id)).cantidad,startStock);
 assert.deepEqual(await historical(),before);
 const rid=await record(promo,q.segments);
 assert.equal((await inventory.byId(stock.id)).cantidad,startStock-6);
 const lines=(await db.query('SELECT s.cantidad,s.price_cents,l.quantity_segment FROM pos_receipt_lines l JOIN sales s ON s.id=l.sale_id WHERE l.receipt_id=$1 ORDER BY s.price_cents DESC',[rid])).rows;
 assert.deepEqual(lines,[{cantidad:4,price_cents:12555,quantity_segment:'regular'},{cantidad:2,price_cents:0,quantity_segment:'discounted'}]);
 assert.equal((await db.query("SELECT sum(before_qty-after_qty)::integer AS n FROM inventory_movements WHERE reason=$1 AND kind='sale'",['Venta POS '+rid])).rows[0].n,6);
 const revised=await service.save(admin,{id:promo.id,expectedRevision:1,rule:{...rule,enabled:false}});
 assert.equal(revised.revision,2);
 assert.deepEqual((await service.history(admin,promo.id)).map(r=>[r.revision,r.enabled]),[[2,false],[1,true]]);
 const nth=await service.save(admin,{rule:{...base(),kind:'nth',groupQty:2,bps:5000}});
 await record(nth,quoteQuantity({qty:3,priceCents:12555},{kind:'nth',every:2,bps:5000}).segments);
 const vol=await service.save(admin,{rule:{...base(),kind:'volume',groupQty:5,bps:2000}});
 await assert.rejects(record(vol,[{kind:'discounted',qty:4,unitPriceCents:10044}]),{code:'23514'});
 await record(vol,quoteQuantity({qty:5,priceCents:12555},{kind:'volume',minimum:5,bps:2000}).segments);
 assert.equal((await inventory.byId(stock.id)).cantidad,startStock-14);
 assert.equal((await inventory.byId(stock.id)).priceCents,12555);
});
