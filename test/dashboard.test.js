const test=require('node:test'),assert=require('node:assert/strict');
const {period}=require('../src/validators/dashboard');
const {overview,localDay,chart,fmt}=require('../src/services/dashboard');
test('Periodos permitidos, zona mexicana y cantidades exactas',()=>{
 assert.equal(period(undefined),30);for(const p of ['7','30','90'])assert.equal(period(p),Number(p));
 for(const p of ['',null,7,'0','91','30.0',['30'],{},'7;DROP TABLE sales'])assert.throws(()=>period(p),e=>e.status===400);
 assert.equal(localDay(new Date('2026-12-09T05:59:59Z')),'2026-12-08');
 assert.equal(localDay(new Date('2026-12-09T06:00:00Z')),'2026-12-09');
 const c=chart([{units:'9007199254740992'},{units:'18014398509481984'},{units:'0'}]);
 assert.equal(c.max,'18014398509481984');assert.deepEqual(c.points.map(x=>x.percent),[50,100,0]);
 assert.equal(fmt('18014398509481984').replace(/\D/g,''),'18014398509481984');
 assert.equal(chart([{units:'0'}]).points[0].percent,0);
});
test('Resumen SQL: propiedad, límites temporales, cancelaciones, ranking, stock y pedidos',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t);
 const {user,inventory,orders,items,newId}=require('../src/repositories');
 const a=await user.create({name:'A',puesto:'CI',email:'a@example.test',password:'CI-password-123',role:'admin'});
 const b=await user.create({name:'B',puesto:'CI',email:'b@example.test',password:'CI-password-123',role:'ventas'});
 const x=await inventory.create({codigo:'A',descripcion:'Prueba',cantidad:5});
 const y=await inventory.create({codigo:'B',descripcion:'Prueba',cantidad:0});
 await inventory.create({codigo:'C',descripcion:'Prueba',cantidad:Number.MAX_SAFE_INTEGER});
 const add=async({owner=a.id,stock=x.id,model='A',n=2,at='2026-12-09T06:00:00Z',status='confirmed'})=>{
  await db.query('INSERT INTO sales(id,cantidad,modelo,fecha,user_id,inventory_id,status,registered_at,cancelled_at,cancelled_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[newId(),n,model,'hist',owner,status==='legacy'?null:stock,status,status==='legacy'?null:at,status==='cancelled'?'2026-12-10T08:00:00Z':null,status==='cancelled'?owner:null]);
 };
 await add({at:'2026-12-03T06:00:00Z',n:3}); // límite inferior incluido
 await add({at:'2026-12-03T05:59:59Z',n:7}); // día previo
 await add({stock:y.id,model:'B',n:4});
 await add({n:10,status:'cancelled'});
 await add({status:'legacy',n:100});
 await add({at:'2026-12-10T06:00:00Z',n:20}); // límite superior excluido
 await add({owner:b.id,n:99,model:'PRIVADO'});
 const o=await orders.create({Nombre:'A',Cliente:'Cliente A',Pedido:'111',Fecha:'03/12/2026',Usuario:a.id});
 await items.create({modelo:'A',descripcion:'Prueba',talla:'M',cantidad:2,Usuario:a.id,bitacora:o.id});
 await orders.create({Nombre:'A',Cliente:'Cliente A2',Pedido:'112',Fecha:'2026-12-09',Usuario:a.id});
 await orders.create({Nombre:'A',Cliente:'Fecha no válida',Pedido:'113',Fecha:'31/02/2026',Usuario:a.id});
 await orders.create({Nombre:'B',Cliente:'CLIENTE_PRIVADO',Pedido:'999',Fecha:'2026-12-09',Usuario:b.id});
 const now=new Date('2026-12-09T12:00:00Z'),r=await overview(a.id,'7',now);
 assert.equal(r.from,'2026-12-03');assert.equal(r.to,'2026-12-09');assert.equal(r.series.length,7);
 assert.deepEqual(r.sales,{confirmed:'2',cancelled:'1',units:'7',cancelledUnits:'10',legacy:'1'});
 assert.deepEqual(r.finance,{priced:'0',complete:'0',revenue:null,margin:null});
 assert.deepEqual(r.ranking.map(x=>[x.model,x.units]),[['B','4'],['A','3']]);
 assert.equal(r.series[0].units,'3');assert.equal(r.series[1].units,'0');assert.equal(r.series[6].units,'4');
 assert.deepEqual(r.orders,{total:'2',withItems:'1',withoutItems:'1',allTime:'3'});
 assert.deepEqual(r.recentOrders.map(x=>x.number),['112','111']);
 assert.equal(r.inventory.units,'9007199254740996');assert.equal(r.inventory.empty,'1');assert.equal(r.inventory.low,'1');
 assert.deepEqual(r.alerts.map(x=>x.code),['B','A']);assert.ok(!JSON.stringify(r).includes('PRIVADO'));
 const wide=await overview(a.id,'30',now);assert.equal(wide.sales.units,'14');
 const other=await overview(b.id,'7',now);assert.equal(other.sales.units,'99');assert.equal(other.orders.total,'1');assert.equal(other.sales.legacy,'0');
 assert.deepEqual(other.inventory,r.inventory);
 const empty=await overview(a.id,'7',new Date('2027-01-01T12:00:00Z'));assert.equal(empty.sales.units,'0');assert.equal(empty.ranking.length,0);assert.equal(empty.orders.total,'0');assert.equal(empty.chart.max,'0');
});
