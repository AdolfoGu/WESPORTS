const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),bcrypt=require('bcryptjs');
test('Migración offline: simulación, FK inválida y carga íntegra sin repetir descuento',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t);
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'wesports-import-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const {importSnapshot}=require('../src/cli/import-mongo');
 const user='000000000000000000000001',inventory='000000000000000000000002',order='000000000000000000000003',item='000000000000000000000004',sale='000000000000000000000005';
 const password=await bcrypt.hash('CI-password-123',10);
 const data={users:[{_id:{$oid:user},name:'Prueba',puesto:'Ventas',email:'CI@example.test',password,role:'ventas'}],images:[],inventarios:[{_id:{$oid:inventory},codigo:'A',descripcion:'Playera',cantidad:3,stockRevision:1}],products:[{_id:{$oid:order},Nombre:'Pedido',Cliente:'Cliente',Pedido:'1',Fecha:'1/12/2026',Usuario:user}],tshirts:[{_id:{$oid:item},modelo:'A',descripcion:'Prueba',talla:'M',cantidad:'2',Usuario:user,bitacora:order}],ventas:[{_id:{$oid:sale},CantidadV:2,Modelo:'A',Fecha:'1/12/2026',Usuario:user,inventoryId:{$oid:inventory},status:'confirmed',registeredAt:{$date:'2026-12-01T00:00:00.000Z'}}]};
 async function write(){for(const [file,docs] of Object.entries(data))await fs.writeFile(path.join(dir,file+'.json'),JSON.stringify(docs));}
 await write();const dry=await importSnapshot(dir);
 assert.equal(dry.mode,'simulación revertida');assert.equal(dry.counts.sales,1);
 assert.equal((await db.query('SELECT count(*) AS n FROM users')).rows[0].n,0);
 data.tshirts[0].bitacora='000000000000000000000099';await write();
 await assert.rejects(importSnapshot(dir,{apply:true}),/23503/);
 assert.equal((await db.query('SELECT count(*) AS n FROM users')).rows[0].n,0);
 data.tshirts[0].bitacora=order;await write();
 const loaded=await importSnapshot(dir,{apply:true});assert.equal(loaded.mode,'aplicado');
 const {user:users,inventory:stocks,sales}=require('../src/repositories');
 assert.equal((await stocks.byId(inventory)).cantidad,3);
 assert.equal((await sales.byOwner(sale,user)).CantidadV,2);
 assert.equal(await users.verify('CI-password-123',(await users.authById(user)).password_hash),true);
 await assert.rejects(importSnapshot(dir,{apply:true}),/Destino no vacío/);
});
