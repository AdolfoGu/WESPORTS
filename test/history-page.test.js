const test=require('node:test'),assert=require('node:assert/strict');
test('Historial paginado con 10,000 filas por módulo, búsqueda global y propietario', {skip:process.env.WESPORTS_PG_TEST!=='1'},async t=>{
 const db=await require('./helpers/postgres').setup(t);
 const {user}=require('../src/repositories/users');
 const {historyPage}=require('../src/repositories/history');
 const create=name=>user.create({name,puesto:'Prueba',email:name+'@example.test',password:'Solo-para-pruebas-01'});
 const owner=await create('uno'),other=await create('dos');
 await db.query("INSERT INTO orders(id,nombre,cliente,pedido,fecha,user_id) SELECT lpad(to_hex(i),24,'0'),'Demo','Equipo',i::text,'2026-12-10',$1 FROM generate_series(1,10000) i",[owner.id]);
 await db.query("INSERT INTO sales(id,modelo,cantidad,fecha,user_id,status) SELECT lpad(to_hex(i),24,'0'),'Modelo '||i,1,'2026-12-10',$1,'legacy' FROM generate_series(1,10000) i",[owner.id]);
 const created='000000000000000000002710';
 const located=await historyPage('orders',owner.id,{creado:created});assert.equal(located.created,created);assert.ok(located.rows.some(x=>x._id===created));
 const denied=await historyPage('orders',other.id,{creado:created});assert.equal(denied.created,null);assert.equal(denied.rows.length,0);
 for(const kind of ['orders','sales']){
  const last=await historyPage(kind,owner.id,{pagina:'99999'});
  assert.equal(last.pages,400);assert.equal(last.page,400);assert.equal(last.rows.length,25);
  assert.equal((await historyPage(kind,owner.id,{q:'10000'})).totals.matches,1);
  assert.equal((await historyPage(kind,other.id,{})).rows.length,0);
 }
});
