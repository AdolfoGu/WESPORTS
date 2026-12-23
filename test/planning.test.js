const test=require('node:test'),assert=require('node:assert/strict');
const {calculate,plan}=require('../src/services/planning');
const {planningQuery}=require('../src/validators/planning');
const row={id:'1'.repeat(24),code:'SKU',model:'M',description:'Test',physical:'10',reserved:'6',available:'4',minimum:'5',series:Array(90).fill('2')};
const f=planningQuery({});
test('RC5: usa saldo disponible, proyección y margen preventivo exactos; no infiere demanda',()=>{
 const r=calculate(row,f,true);assert.equal(r.minimumGap,'1');assert.equal(r.suggested,'16');assert.equal(r.forecast.coverage,'2.0');assert.equal(r.forecast.lead,'14');assert.equal(r.forecast.buffer,'6');assert.equal(r.observed30,'60');
 const no=calculate({...row,series:Array(90).fill('0')},f,true);assert.equal(no.forecast,null);assert.equal(no.suggested,'1');
 const exhausted=calculate({...row,available:'0',minimum:'0'},f,false);assert.equal(exhausted.suggested,'1');
 const big=calculate({...row,series:Array(90).fill('9007199254740991')},f,true);assert.equal(big.forecast.lead,'63050394783186937');
});
test('RC5: valida escenarios y separa privilegios de demanda global',async()=>{
 for(const q of [{lead:'0'},{buffer:'91'},{scope:'__proto__'},{q:['x']},{page:'-1'}])assert.throws(()=>planningQuery(q),{status:400});
 let reads=0;const deps={read:async(f,day,include)=>{reads++;return {records:[row],total:1,pages:1,page:1,size:25};}};
 const warehouse=await plan({id:row.id,role:'almacen'},{},new Date('2026-12-10T12:00:00Z'),deps);assert.equal(warehouse.includeDemand,false);assert.equal(warehouse.records[0].forecast,null);assert.equal(warehouse.records[0].observed30,undefined);assert.equal(warehouse.records[0].series,undefined);
 const admin=await plan({id:row.id,role:'admin'},{},new Date('2026-12-10T12:00:00Z'),deps);assert.equal(admin.records[0].forecast.units,'14');
 for(const role of ['ventas','consulta'])await assert.rejects(plan({id:row.id,role},{},new Date(),deps),{status:403});assert.equal(reads,2);
});
test('RC5 PostgreSQL: sólo activos vinculados, reservas, demanda global agregada y lectura sin cambios',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t),{inventory,images,newId}=require('../src/repositories');
 const admin='a'.repeat(24),seller='b'.repeat(24),warehouse='c'.repeat(24);
 for(const [id,role] of [[admin,'admin'],[seller,'ventas'],[warehouse,'almacen']])await db.query("INSERT INTO users(id,name,puesto,email,password_hash,role) VALUES($1,'Test','Test',$2,'test',$3)",[id,id+'@example.test',role]);
 const create=async(code)=>{await images.create({title:code,description:'Test',filename:code+'.png',path:'/img/'+code+'.png',originalname:code+'.png',mimetype:'image/png',size:1});return inventory.create({codigo:code,descripcion:'Test',cantidad:10,minStock:5});};
 const a=await create('PLAN-A'),b=await create('PLAN-B');await images.setArchived((await images.byTitle('PLAN-B')).id,true);
 await inventory.create({codigo:'UNLINKED',descripcion:'Test',cantidad:0});
 await db.transaction(async c=>{await require('../src/repositories/movements').context(c,{actor:admin,reason:'Reserva manual'});await c.query('UPDATE inventory SET reserved_qty=6,stock_revision=stock_revision+1 WHERE id=$1',[a.id]);});
 const now=new Date('2026-12-10T12:00:00Z');
 const add=async(id,n,at,status='confirmed')=>db.query('INSERT INTO sales(id,cantidad,modelo,fecha,user_id,inventory_id,status,registered_at,cancelled_at,cancelled_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[newId(),n,'PLAN-A','CI',id,a.id,status,at,status==='cancelled'?at:null,status==='cancelled'?id:null]);
 for(let i=1;i<=60;i++){const at=new Date(now.getTime()-i*86400000);await add(admin,1,at);await add(seller,1,at);}
 await add(seller,999,now);await add(seller,999,new Date(now.getTime()-86400000),'cancelled');
 const before=await inventory.byId(a.id);
 const report=await plan({id:admin,role:'admin'},{scope:'all'},now);assert.equal(report.total,1);assert.equal(report.records[0].suggested,'16');assert.equal(report.records[0].observed30,'60');
 const basic=await plan({id:warehouse,role:'almacen'},{scope:'all'},now);assert.equal(basic.records[0].suggested,'1');assert.equal(basic.records[0].observed30,undefined);
 assert.deepEqual(await inventory.byId(a.id),before);assert.equal((await plan({id:admin,role:'admin'},{q:'missing'},now)).total,0);
});

test('RC5: exportación respeta roles, conserva cantidades exactas y neutraliza fórmulas',()=>{
 const {tables}=require('../src/services/planning'),{csv,xlsx}=require('../src/utils/report-export');
 const record=calculate({...row,description:'=1+1'},f,false),report={filters:f,today:'2026-12-10',includeDemand:false,total:1,records:[record]};
 const t=tables(report);assert.equal(t[1].rows.length,2);assert.doesNotMatch(t[1].rows[0].join('|'),/Ventas 30 días|Pronóstico 7 días/);assert.match(csv(t[1].rows),/"'=1\+1"/);assert.equal(xlsx(t).subarray(0,2).toString(),'PK');
 assert.throws(()=>planningQuery({format:'pdf'}),{status:400});
});
