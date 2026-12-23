// Exclusivo del contenedor efímero de CI. No ejecutar con datos reales.
if(process.env.WESPORTS_CI_TRANSACTION!=='1'||process.env.DATABASE_URL||!process.env.PGPASSWORD)throw Error('Entorno de pruebas requerido.');
const assert=require('node:assert/strict'),db=require('./src/database');
const {user,inventory,sales,images,newId,orders,items}=require('./src/repositories');
const {add}=require('./src/services/order-catalog');
const {allocateExisting,reserveItem}=require('./src/services/order-allocations');
const {changeItem}=require('./src/services/order-item-management');
const {setOrderReservation}=require('./src/services/order-reservations');
const variants=require('./src/repositories/variants');
const {auditIntegrity}=require('./src/repositories/integrity');
const {planReconciliation,reconcileSku}=require('./src/repositories/reconciliation');
const {deleteInventory,editInventory}=require('./src/services/sales');
const {registerSale,cancelSale}=require('./src/services/sales');
async function main(){
 await db();
 try{
  const owner=(await user.create({name:'CI',puesto:'Prueba',email:newId()+'@example.test',password:'CI-password-123'})).id;
  const stock=await inventory.create({codigo:'CI-'+newId(),descripcion:'Prueba Compose',cantidad:3});
  const req={stockId:stock.id,userId:owner,requestId:newId(),amount:'2'};
  assert.equal((await registerSale(req)).repeated,false);
  assert.equal((await inventory.byId(stock.id)).cantidad,1);
  assert.equal((await registerSale(req)).repeated,true);
  assert.equal((await cancelSale({saleId:req.requestId,userId:owner})).repeated,false);
  assert.equal((await cancelSale({saleId:req.requestId,userId:owner})).repeated,true);
  assert.equal((await inventory.byId(stock.id)).cantidad,3);
  assert.equal((await sales.byOwner(req.requestId,owner)).status,'cancelled');
  await assert.rejects(db.query('DELETE FROM sales WHERE id=$1',[req.requestId]),e=>e.code==='42501');
  await assert.rejects(db.query('CREATE TABLE wesports.ci_forbidden(id integer)'),e=>e.code==='42501');
  // Validate the actual application DB role, not the privileged integration-test role.
  assert.equal((await auditIntegrity()).critical,0);
  await user.setRole(owner,'admin');
  const code='CI-RECON-'+newId();
  const product=await images.create({title:code,description:'Fixture temporal',filename:code+'.png',path:'/img/up/'+code+'.png',originalname:code+'.png',mimetype:'image/png',size:0});
  const variant=await variants.change(product.id,{action:'create',sku:code+'-M',size:'M'});
  const historic=await inventory.create({codigo:variant.sku,descripcion:'Fixture temporal',cantidad:7,priceCents:12500,costCents:8000});
  const plan=await planReconciliation();assert.equal(plan.critical,0);
  const candidate=plan.skuReview.find(g=>g.status==='candidate').examples.find(x=>x.stockId===historic.id);
  assert.ok(candidate);
  const result=await reconcileSku({stockId:historic.id,variantId:variant.id,actorId:owner,token:candidate.confirmationToken,confirmation:'CONFIRMAR'});
  assert.equal(result.mode,'applied');
  const reconciled=await inventory.byId(historic.id);
  assert.equal(reconciled.variantId,variant.id);assert.equal(reconciled.cantidad,7);assert.equal(reconciled.priceCents,12500);assert.equal(reconciled.costCents,8000);
  assert.equal((await auditIntegrity()).critical,0);
  await editInventory({stockId:historic.id,userId:owner,code:variant.sku,description:'Fixture temporal',amount:'7',revision:String(reconciled.stockRevision),reserved:'6',reason:'Reserva de laboratorio'});
  const reserved=await inventory.byId(historic.id);assert.equal(reserved.availableQty,1);assert.equal(reserved.reservedQty,6);
  await assert.rejects(registerSale({stockId:historic.id,userId:owner,requestId:newId(),amount:'2',revision:String(reserved.stockRevision)}),e=>e.status===409);
  await assert.rejects(deleteInventory(historic.id,owner),e=>e.status===409);
  await editInventory({stockId:historic.id,userId:owner,code:variant.sku,description:'Fixture temporal',amount:'7',revision:String(reserved.stockRevision),reserved:'0',reason:'Liberación de laboratorio'});
  assert.equal((await inventory.reservationHistory(historic.id)).length,2);
  assert.equal((await auditIntegrity()).critical,0);
  const order=await orders.create({Nombre:'CI',Cliente:'CI',Pedido:'CI-'+newId(),Fecha:'2026-12-10',Usuario:owner});
  let state=await inventory.byId(historic.id);
  const bound=await setOrderReservation({orderId:order.id,stockId:historic.id,userId:owner,amount:'2',revision:String(state.stockRevision)});
  assert.equal(bound.reserved,2);
  await assert.rejects(editInventory({stockId:historic.id,userId:owner,code:variant.sku,description:'Fixture temporal',amount:'7',revision:String(bound.revision),reserved:'0',reason:'No liberar pedido'}),e=>e.status===409);
  await assert.rejects(db.query('DELETE FROM order_reservation_events WHERE order_id=$1',[order.id]),e=>e.code==='42501');
  // RC6: el usuario limitado concilia y reserva por partida sin duplicar saldo.
  const actor={id:owner,role:'admin'};
  const line=await add(actor,{orderId:order.id,productId:product.id,variantId:variant.id,amount:'3'});
  await allocateExisting(actor,{orderId:order.id,itemId:line.id,stockId:historic.id,amount:'2',expectedAmount:'0',expectedHeld:'2'});
  assert.equal((await inventory.byId(historic.id)).reservedQty,2);
  const extra=await reserveItem(actor,{orderId:order.id,itemId:line.id,stockId:historic.id,amount:'3',expectedAmount:'2',expectedHeld:'2',revision:String(bound.revision)});
  assert.equal(extra.linked,3);
  assert.equal((await inventory.byId(historic.id)).cantidad,7);
  await assert.rejects(db.query('DELETE FROM order_item_allocation_events WHERE order_id=$1',[order.id]),e=>e.code==='42501');
  await assert.rejects(db.query('UPDATE order_state_events SET reason=$2 WHERE order_id=$1',[order.id,'No permitido']),e=>e.code==='42501');
  await changeItem(actor,{orderId:order.id,itemId:line.id,expectedRequested:'3',expectedAssigned:'3',remove:true,confirmRelease:'yes'});
  assert.equal(await items.byOwner(line.id,owner),null);
  assert.equal((await inventory.byId(historic.id)).reservedQty,0);
  await orders.remove(order.id,owner);
  assert.equal((await auditIntegrity()).critical,0);
  // RC4.2: permisos reales de PostgreSQL, historial y UUID de clasificación.
  const promoAdmin=require('./src/services/pos-promotion-admin');
  const classification=require('./src/repositories/classifications');
  const categoryName='CI-'+newId();
  await classification.change({kind:'category',action:'create',value:categoryName});
  const category=(await promoAdmin.options(actor,categoryName)).find(o=>o.scope==='category'&&o.label===categoryName);
  assert.ok(category);
  const rule={name:'Regla CI',scope:'category',target:category.id,bps:1000,priority:0,enabled:false,startsAt:Date.now()-60000,endsAt:Date.now()+60000};
  const promo=await promoAdmin.save(actor,{rule});
  await assert.rejects(db.query('UPDATE pos_promotion_revisions SET enabled=true WHERE promotion_id=$1',[promo.id]),{code:'42501'});
  await assert.rejects(db.query('DELETE FROM pos_promotion_revisions WHERE promotion_id=$1',[promo.id]),{code:'42501'});
  await assert.rejects(db.query('UPDATE product_categories SET promotion_identity=gen_random_uuid() WHERE name=$1',[categoryName]),{code:'42501'});
  await classification.change({kind:'category',action:'rename',original:categoryName,value:categoryName+'-new'});
  assert.ok((await promoAdmin.options(actor,categoryName+'-new')).some(o=>o.id===category.id));
  await promoAdmin.save(actor,{id:promo.id,expectedRevision:1,rule:{...rule,bps:1500}});
  assert.equal((await promoAdmin.history(actor,promo.id)).length,2);
  // Remove the synthetic product without leaving an image reference for backup validation.
  await deleteInventory(historic.id,owner);
  await variants.change(product.id,{action:'delete',variantId:variant.id,confirm:'yes'});
  await images.remove(product.id);
  assert.equal((await auditIntegrity()).critical,0);
  // RC9: registros históricos financieros no editables por la cuenta limitada.
  for(const table of ['pos_cash_entries','pos_cash_sessions','pos_refunds','pos_credit_entries','pos_customers']){
   await assert.rejects(db.query('DELETE FROM '+table+' WHERE false'),{code:'42501'});
  }
  await assert.rejects(db.query('UPDATE pos_cash_sessions SET opening_cents=0 WHERE false'),{code:'42501'});
  await assert.rejects(db.query('UPDATE pos_credit_entries SET amount_cents=1 WHERE false'),{code:'42501'});
  console.log('PostgreSQL autenticado: transacciones, permisos, auditoría y conciliación correctos.');
 }finally{await db.close();}
}
main().catch(e=>{console.error(e.name,e.code||'',e.message);process.exitCode=1;});
