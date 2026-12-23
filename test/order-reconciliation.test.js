const test=require('node:test'),assert=require('node:assert/strict');
const {analyze,diagnose}=require('../src/services/order-reconciliation');
const id='a'.repeat(24),itemId='b'.repeat(24),stockId='c'.repeat(24),otherId='d'.repeat(24);
const item={id:itemId,code:'SKU-CH',size:'CH',requested:'30'};
const stock={stockId,code:'SKU-CH',sku:'SKU-CH',model:'M',variantId:otherId,size:'CH',quantity:'3'};
const data=(items,reservations)=>({orderId:id,items,reservations});
test('RC6 diagnóstico: candidato verificable no se asigna ni reduce pendientes',()=>{
 const r=analyze(data([item],[stock]));assert.equal(r.counts.candidate,1);assert.equal(r.requested,'30');assert.equal(r.held,'3');assert.equal(r.allocated,'0');assert.equal(r.unassigned,'3');assert.equal(r.pending,'30');
});
test('RC6 diagnóstico: no supone talla ni asignación histórica',()=>{
 for(const [items,s,status] of [
 [[{...item,code:'M'}],{...stock,code:'M',sku:null,variantId:null,size:null},'unverified_variant'],
 [[{...item,code:'M'}],stock,'unverified_variant'],
 [[{...item,size:'S'}],stock,'unverified_variant'],
 [[item,{...item,id:otherId}],stock,'ambiguous'],
 [[{...item,requested:'2'}],stock,'excess'],
 [[],stock,'no_item']
 ])assert.equal(analyze(data(items,[s])).reservations[0].status,status);
 const duplicate=analyze(data([item],[stock,{...stock,stockId:otherId}]));assert.equal(duplicate.counts.ambiguous,2);
 const large=analyze(data([{...item,requested:'9007199254740991'},{...item,id:otherId,requested:'9007199254740991'}],[]));assert.equal(large.requested,'18014398509481982');
});
test('RC6 diagnóstico: permisos y propietario se aplican antes de leer',async()=>{
 let calls=0;const deps={read:async(order,owner)=>{calls++;assert.equal(order,id);assert.equal(owner,otherId);return data([item],[stock]);}};
 for(const role of ['consulta','almacen'])await assert.rejects(diagnose({id:otherId,role},id,deps),{status:403});
 await assert.rejects(diagnose({id:otherId,role:'ventas'},'bad',deps),{status:400});
 const r=await diagnose({id:otherId,role:'ventas'},id,deps);assert.equal(r.counts.candidate,1);assert.equal(calls,1);
});
test('RC6 PostgreSQL: conserva reserva histórica sin asignar y aísla pedidos',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t),{inventory,images,orders,items}=require('../src/repositories');
 const owner='1'.repeat(24),other='2'.repeat(24);
 for(const uid of [owner,other])await db.query("INSERT INTO users(id,name,puesto,email,password_hash,role) VALUES($1,'Test','Test',$2,'test','ventas')",[uid,uid+'@example.test']);
 await images.create({title:'RC6-M',description:'Test',filename:'rc6.png',path:'/uploads/rc6.png',originalname:'rc6.png',mimetype:'image/png',size:1});
 const inv=await inventory.create({codigo:'RC6-M',descripcion:'Test',cantidad:66});
 const order=await orders.create({Nombre:'A',Cliente:'Test',Pedido:'606',Fecha:'10/12/2026',Usuario:owner});
 await items.create({modelo:'RC6-M',descripcion:'Test',talla:'CH',cantidad:30,Usuario:owner,bitacora:order.id});
 await require('../src/services/order-reservations').setOrderReservation({orderId:order.id,stockId:inv.id,userId:owner,amount:'3',revision:String(inv.stockRevision)});
 const before=await inventory.byId(inv.id);
 const result=await diagnose({id:owner,role:'ventas'},order.id);assert.equal(result.requested,'30');assert.equal(result.unassigned,'3');assert.equal(result.counts.unverified_variant,1);assert.equal(result.allocated,'0');
 await assert.rejects(diagnose({id:other,role:'ventas'},order.id),{status:404});
 assert.deepEqual(await inventory.byId(inv.id),before);
 assert.equal((await db.query('SELECT qty FROM order_stock_reservations WHERE order_id=$1',[order.id])).rows[0].qty,3);
});
