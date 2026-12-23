const test=require('node:test'),assert=require('node:assert/strict');
test('Auditoría de solo lectura distingue historial, stock y movimientos inconsistentes',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t);
 const {auditIntegrity}=require('../src/repositories/integrity'),{images,inventory,newId}=require('../src/repositories');
 const p=await images.create({title:'P',description:'Modelo',filename:'p.png',path:'/img/up/p.png',originalname:'p.png',mimetype:'image/png',size:0});
 const variant=newId();await db.query("INSERT INTO product_variants(id,product_id,sku) VALUES($1,$2,'P-M')",[variant,p.id]);
 const stock=await inventory.create({codigo:'P',descripcion:'Modelo',cantidad:10});
 await inventory.create({codigo:'P-M',descripcion:'SKU',cantidad:2,variantId:variant});
 await inventory.create({codigo:'HIST',descripcion:'Histórico',cantidad:3});
 const initial=await auditIntegrity();assert.equal(initial.critical,0);
 const counts=Object.fromEntries(initial.findings.map(x=>[x.key,x.count]));assert.equal(counts.inventory_unlinked,1);assert.equal(counts.inventory_unassigned,1);
 // Simular historial incoherente únicamente en la base desechable del test.
 await db.query("INSERT INTO inventory_movements(inventory_id,codigo,kind,before_qty,after_qty,reason) VALUES($1,'P','adjustment',9,8,'Fixture de auditoría')",[stock.id]);
 const changed=await auditIntegrity(),byKey=Object.fromEntries(changed.findings.map(x=>[x.key,x.count]));
 assert.equal(byKey.stock_latest_mismatch,1);assert.equal(byKey.movement_chain,1);assert.equal(changed.critical,2);
 assert.equal((await inventory.byId(stock.id)).cantidad,10);
 assert.equal((await auditIntegrity()).critical,2);
});
