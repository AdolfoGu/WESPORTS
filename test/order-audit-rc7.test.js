const test=require('node:test'),assert=require('node:assert/strict');
test('RC7.2 auditoría detecta identidad explícita, referencias y autoría sin modificar datos',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t),{images,inventory,orders,newId}=require('../src/repositories');
 const {auditIntegrity,auditSnapshot}=require('../src/repositories/integrity');
 const {planReconciliation}=require('../src/repositories/reconciliation');
 const catalog=require('../src/services/order-catalog'),{reserveItem}=require('../src/services/order-allocations'),{transition}=require('../src/services/order-lifecycle');
 const variants=require('../src/repositories/variants');
 const owner=newId(),other=newId(),actor={id:owner,role:'ventas'};
 for(const uid of [owner,other])await db.query("INSERT INTO users(id,name,puesto,email,password_hash,role) VALUES($1,'Test','Test',$2,'test','ventas')",[uid,uid+'@example.test']);
 const p=await images.create({title:'RC7-AUDIT',description:'Test',filename:'rc7.png',path:'/img/up/rc7.png',originalname:'rc7.png',mimetype:'image/png',size:0});
 const v=await variants.change(p.id,{action:'create',sku:'RC7-AUDIT-M',size:'M'});
 const stock=await inventory.create({codigo:v.sku,descripcion:'Test',cantidad:10,variantId:v.id});
 const order=await orders.create({Nombre:'A',Cliente:'Test',Pedido:'702',Fecha:'10/12/2026',Usuario:owner});
 const add=orderId=>catalog.add(actor,{orderId,productId:p.id,variantId:v.id,amount:'2'});
 const line=await add(order.id);
 await reserveItem(actor,{orderId:order.id,itemId:line.id,stockId:stock.id,amount:'2',expectedAmount:'0',expectedHeld:'0',revision:String(stock.stockRevision)});
 await transition(actor,{orderId:order.id,expectedState:'pending',state:'preparing',reason:'Prueba RC7'});
 const second=await orders.create({Nombre:'A',Cliente:'Test',Pedido:'703',Fecha:'10/12/2026',Usuario:owner});
 const pending=await add(second.id);
 assert.equal((await auditIntegrity()).critical,0);
 const baseline=await inventory.byId(stock.id);
 // Simula una restauración dañada exclusivamente en una transacción de la BD desechable.
 // El rollback obligatorio preserva la semántica de producción y el historial original.
 const rollback=new Error('rollback de fixture');
 await assert.rejects(db.transaction(async c=>{
  await c.query("SET LOCAL session_replication_role = 'replica'");
  await c.query("UPDATE order_items SET talla='XL',user_id=$2 WHERE id=$1",[pending.id,other]);
  await c.query('UPDATE order_item_allocation_events SET actor_id=$2 WHERE item_id=$1',[line.id,other]);
  await c.query('UPDATE order_reservation_events SET actor_id=$2 WHERE order_id=$1',[order.id,other]);
  await c.query('UPDATE order_state_events SET actor_id=$2 WHERE order_id=$1',[order.id,other]);
  await c.query("INSERT INTO order_state_events(order_id,actor_id,before_state,after_state,reason) VALUES($1,$2,'draft','preparing','Fixture inválido')",[newId(),owner]);
  await c.query('UPDATE order_item_allocations SET order_id=$2 WHERE item_id=$1',[line.id,second.id]);
  await c.query("SET LOCAL session_replication_role = 'origin'");
  const report=await auditSnapshot(c),byKey=Object.fromEntries(report.findings.map(x=>[x.key,x.count]));
  assert.equal(byKey.order_item_owner,1);assert.equal(byKey.order_item_catalog_identity,1);
  assert.equal(byKey.order_event_actor,3);assert.equal(byKey.order_state_event_reference,1);
  assert.equal(byKey.order_state_transition,1);assert.equal(byKey.allocation_identity,1);
  assert.ok(report.critical>=8);
  const repeated=await auditSnapshot(c);assert.deepEqual(repeated.findings,report.findings);
  throw rollback;
 }),e=>e===rollback);
 assert.deepEqual(await inventory.byId(stock.id),baseline);
 assert.equal((await auditIntegrity()).critical,0);
 assert.equal((await planReconciliation()).critical,0);
});
