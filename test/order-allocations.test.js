const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
test('RC6.2: asignar reserva existente conserva saldo, protege cantidades, identidad e historial',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t,{version:12}),{inventory,images,orders,items}=require('../src/repositories');
 const {allocateExisting,reserveItem}=require('../src/services/order-allocations'),{setOrderReservation}=require('../src/services/order-reservations');
 const owner='1'.repeat(24),other='2'.repeat(24),actor={id:owner,role:'ventas'};
 for(const uid of [owner,other])await db.query("INSERT INTO users(id,name,puesto,email,password_hash,role) VALUES($1,'Test','Test',$2,'test','ventas')",[uid,uid+'@example.test']);
 const product=await images.create({title:'RC6-A',description:'Test',filename:'rc6a.png',path:'/uploads/rc6a.png',originalname:'rc6a.png',mimetype:'image/png',size:1});
 const variant=await require('../src/repositories/variants').change(product.id,{action:'create',sku:'RC6-A-CH',size:'CH',color:'Amarillo'});
 const inv=await inventory.create({codigo:'RC6-A-CH',descripcion:'Test',cantidad:10,variantId:variant.id});
 const order=await orders.create({Nombre:'A',Cliente:'Test',Pedido:'607',Fecha:'10/12/2026',Usuario:owner});
 const add=(talla,cantidad)=>items.create({modelo:'RC6-A-CH',descripcion:'Test',talla,cantidad,Usuario:owner,bitacora:order.id});
 const one=await add('CH',4),two=await add('CH',4),wrong=await add('XL',4);
 await setOrderReservation({orderId:order.id,stockId:inv.id,userId:owner,amount:'5',revision:String(inv.stockRevision)});
 const before=await inventory.byId(inv.id),sql=await fs.readFile(path.join(__dirname,'../db/013-order-item-allocations.sql'),'utf8');
 await db.query(sql);await db.query(sql);
 await db.query(await fs.readFile(path.join(__dirname,'../db/014-order-ready.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/015-pos-payments.sql'),'utf8'));await db.query(await fs.readFile(path.join(__dirname,'../db/016-pos-discounts.sql'),'utf8'));
 assert.deepEqual(await inventory.byId(inv.id),before);
 assert.equal((await db.query('SELECT count(*)::int AS n FROM order_item_allocations')).rows[0].n,0);
 const assign=(itemId,amount,expectedAmount='0',user=actor)=>allocateExisting(user,{orderId:order.id,itemId,stockId:inv.id,amount,expectedAmount,expectedHeld:'5'});
 await assert.rejects(assign(one.id,'1','0',{id:other,role:'ventas'}),{status:404});
 await assert.rejects(assign(wrong.id,'1'),{status:409});
 await assert.rejects(assign(one.id,'5'),{status:409});
 // Cada entrada adquiere identidad ANTES de bloquear el pedido. Simular un
 // escritor de catálogo con el bloqueo global, sin depender de tiempos de carrera.
 const {lockIdentity}=require('../src/repositories/product-identity');
 const {releaseUnassigned}=require('../src/services/order-item-management');
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const checkLockOrder=async(fn,expectedStatus)=>{
  let pending;
  try{
   await db.transaction(async c=>{
    await lockIdentity(c);
    pending=Promise.allSettled([fn()]);
    let waiting=false;
    for(let i=0;i<100;i++){
     const result=await c.query("SELECT EXISTS(SELECT 1 FROM pg_locks WHERE locktype='advisory' AND database=(SELECT oid FROM pg_database WHERE datname=current_database()) AND classid=87231 AND objid=21073 AND NOT granted) AS waiting");
     if(result.rows[0].waiting){waiting=true;break;}
     await delay(20);
    }
    assert.equal(waiting,true,'La operación debe esperar el bloqueo de identidad');
    // Si ya hubiera bloqueado el pedido, NOWAIT fallaría y revelaría orden inverso.
    await c.query('SELECT id FROM orders WHERE id=$1 FOR UPDATE NOWAIT',[order.id]);
   });
  }finally{if(pending)await pending;}
  const [result]=await pending;
  if(expectedStatus){assert.equal(result.status,'rejected');assert.equal(result.reason.status,expectedStatus);}
  else assert.equal(result.status,'fulfilled');
 };
 await checkLockOrder(()=>assign(one.id,'0'));
 await checkLockOrder(()=>reserveItem(actor,{orderId:order.id,itemId:one.id,stockId:inv.id,amount:'0',expectedAmount:'0',expectedHeld:'5',revision:String(before.stockRevision)}));
 await checkLockOrder(()=>setOrderReservation({orderId:order.id,stockId:inv.id,userId:owner,amount:'5',revision:String(before.stockRevision)}));
 await checkLockOrder(()=>releaseUnassigned(actor,{orderId:order.id,stockId:inv.id,amount:'1',expectedHeld:'4',expectedUnassigned:'5',revision:String(before.stockRevision)}),409);
 assert.deepEqual(await inventory.byId(inv.id),before);
 const races=await Promise.allSettled([assign(one.id,'4'),assign(two.id,'4')]);
 assert.equal(races.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(races.filter(x=>x.status==='rejected'&&x.reason.status===409).length,1);
 const assigned=races[0].status==='fulfilled'?one:two;
 await assert.rejects(assign(assigned.id,'1'),{status:409});
 await assert.rejects(db.query('UPDATE order_items SET cantidad=3 WHERE id=$1',[assigned.id]),{code:'23514'});
 await assert.rejects(db.query('UPDATE order_items SET talla=$2 WHERE id=$1',[assigned.id,'XL']),{code:'23514'});
 await assert.rejects(items.remove(assigned.id,owner),{code:'23503'});
 await assert.rejects(setOrderReservation({orderId:order.id,stockId:inv.id,userId:owner,amount:'3',revision:String(before.stockRevision)}),{code:'23514'});
 assert.deepEqual(await inventory.byId(inv.id),before);
 await assign(assigned.id,'0','4');
 assert.deepEqual(await inventory.byId(inv.id),before);
 const events=(await db.query('SELECT before_qty,after_qty FROM order_item_allocation_events ORDER BY id')).rows;
 assert.deepEqual(events,[{before_qty:0,after_qty:4},{before_qty:4,after_qty:0}]);
 assert.equal((await db.query('SELECT qty FROM order_stock_reservations WHERE order_id=$1 AND inventory_id=$2',[order.id,inv.id])).rows[0].qty,5);
 // 5 unidades históricas quedan intactas; reservar desde una partida suma sólo su delta.
 const request=(itemId,amount,expectedAmount,expectedHeld,revision,user=actor)=>reserveItem(user,{orderId:order.id,itemId,stockId:inv.id,amount,expectedAmount,expectedHeld,revision});
 const rev=String(before.stockRevision);
 await assert.rejects(request(wrong.id,'2','0','5',rev),{status:409});
 assert.deepEqual(await inventory.byId(inv.id),before); // rollback después de incrementar agregado
 await assert.rejects(request(one.id,'5','0','5',rev),{status:409});
 await assert.rejects(request(one.id,'1','0','5',rev,{id:other,role:'ventas'}),{status:404});
 const unchanged=await request(one.id,'0','0','5',rev);
 assert.equal(unchanged.changed,false);assert.equal(unchanged.assigned,0);assert.deepEqual(await inventory.byId(inv.id),before);
 const added=await request(one.id,'4','0','5',rev);
 assert.equal(added.changed,true);assert.equal(added.requested,4);assert.equal(added.assigned,4);assert.equal(added.linked,9);assert.equal(added.available,1);
 const {workspace}=require('../src/services/order-workspace');
 const view=await workspace(actor,order.id);
 assert.deepEqual(view.totals,{requested:'12',assigned:'4',held:'9',unassigned:'5',pending:'8',percent:33.33});
 assert.equal(view.lines.find(l=>l.id===one.id).coverage,'full');
 assert.equal(view.lines.find(l=>l.id===wrong.id).canReserve,false);
 assert.equal(view.historical[0].unassigned,'5');assert.equal(view.needsReconciliation,true);
 await assert.rejects(workspace({id:other,role:'ventas'},order.id),{status:404});
 await assert.rejects(workspace({id:owner,role:'almacen'},order.id),{status:403});

 await assert.rejects(request(two.id,'2','0','9',String(added.revision)),{status:409});
 await assert.rejects(request(one.id,'0','4','9',rev),{status:409});
 assert.equal((await inventory.byId(inv.id)).reservedQty,9);
 assert.equal((await db.query('SELECT qty FROM order_item_allocations WHERE item_id=$1',[one.id])).rows[0].qty,4);
 const same=await request(one.id,'4','4','9',String(added.revision));
 assert.equal(same.changed,false);assert.equal(same.assigned,4);assert.equal(same.revision,added.revision);
 const released=await request(one.id,'0','4','9',String(added.revision));
 assert.equal(released.changed,true);
 assert.equal(released.assigned,0);assert.equal(released.linked,5);assert.equal(released.available,5);
 assert.equal((await inventory.byId(inv.id)).cantidad,10);
 assert.equal((await db.query('SELECT count(*)::int AS n FROM order_item_allocations')).rows[0].n,0);
 // Crear desde cero cuando no hay reserva histórica, y liberar el último saldo.
 await setOrderReservation({orderId:order.id,stockId:inv.id,userId:owner,amount:'0',revision:String(released.revision)});
 const fresh=await inventory.byId(inv.id);
 const direct=await request(two.id,'3','0','0',String(fresh.stockRevision));
 assert.equal(direct.linked,3);assert.equal(direct.available,7);
 const final=await request(two.id,'0','3','3',String(direct.revision));
 assert.equal(final.linked,0);assert.equal(final.available,10);
 assert.equal((await db.query('SELECT count(*)::int AS n FROM order_stock_reservations WHERE order_id=$1',[order.id])).rows[0].n,0);
});
