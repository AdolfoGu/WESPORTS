const test=require('node:test'),assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const {overview}=require('../src/services/dashboard');
const {report}=require('../src/services/reports');
const {answer}=require('../src/services/assistant');
test('Laboratorio de lectura concurrente: 4,000 ventas, alcance por usuario y exactitud',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t),{user,inventory}=require('../src/repositories');
 const a=await user.create({name:'A',puesto:'CI',email:'load-a@example.test',password:'CI-password-123',role:'admin'});
 const b=await user.create({name:'B',puesto:'CI',email:'load-b@example.test',password:'CI-password-123',role:'ventas'});
 const stock=await inventory.create({codigo:'LOAD',descripcion:'CI',cantidad:100});
 await db.query("INSERT INTO sales(id,cantidad,modelo,fecha,user_id,inventory_id,status,registered_at,price_cents,cost_cents) SELECT lpad(to_hex(i),24,'0'),2,'LOAD','CI',CASE WHEN i<=3000 THEN $1::entity_id ELSE $2::entity_id END,$3,'confirmed','2026-12-08T12:00:00Z',1000,500 FROM generate_series(1,4000) i",[a.id,b.id,stock.id]);
 const now=new Date('2026-12-09T12:00:00Z'),q={from:'2026-12-01',to:'2026-12-09'};
 const start=performance.now();
 const results=await Promise.all(Array.from({length:12},(_,i)=>i%3===0?overview(a.id,'7',now):i%3===1?report(b,q,now):answer(a,{topic:'summary'},now)));
 for(const [i,r] of results.entries()){
  if(i%3===1){assert.equal(r.count,1000);assert.equal(r.summary.units,'2000');assert.equal(r.summary.revenue,'2000000');assert.equal(r.summary.margin,undefined);}
  else {assert.equal(r.sales.units,'6000');assert.equal(r.finance.revenue,'6000000');}
 }
 assert.equal((await inventory.byId(stock.id)).cantidad,100);
 t.diagnostic('12 lecturas concurrentes sobre 4,000 ventas sintéticas: '+Math.round(performance.now()-start)+' ms (medición del laboratorio, no SLA)');
});
