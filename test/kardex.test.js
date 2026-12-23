const test=require('node:test'),assert=require('node:assert/strict');
const {kardexQuery,kardexHref}=require('../src/validators/kardex-query');
test('Kardex normaliza identificadores y acota filtros',()=>{
 const id='0123456789ABCDEF01234567';assert.deepEqual(kardexQuery({registro:id,tipo:'invalid',pagina:['2']}),{id:id.toLowerCase(),type:'all',page:1,size:25});
 assert.throws(()=>kardexQuery({registro:['x']}),e=>e.status===400);
 assert.match(kardexHref(kardexQuery({registro:id,tipo:'physical',pagina:'2'})),/tipo=physical&pagina=2$/);
});
test('Kardex separa historial físico y reservas por ID y pagina sin mezclar registros',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t),{inventory,user,images}=require('../src/repositories'),{editInventory}=require('../src/services/sales'),{kardex}=require('../src/repositories/movements');
 const actor=await user.create({name:'Operador',puesto:'Prueba',email:'kardex@example.test',password:'test-password-123'});
 await images.create({title:'KDX',description:'Modelo',filename:'kdx.png',path:'/img/up/kdx.png',originalname:'kdx.png',mimetype:'image/png',size:0});
 const stock=await inventory.create({codigo:'KDX',descripcion:'Modelo',cantidad:10}),other=await inventory.create({codigo:'OTHER',descripcion:'Otro',cantidad:50});
 for(let i=0;i<26;i++)await editInventory({stockId:stock.id,code:'KDX',description:'Modelo',amount:'10',revision:String(i),userId:actor.id,reserved:String(i%2===0?2:1),reason:'Reserva de prueba'});
 const run=(type='all',page=1)=>kardex(kardexQuery({registro:stock.id,tipo:type,pagina:String(page)}));
 const first=await run(),next=await run('all',2);assert.equal(first.total,27);assert.equal(first.events.length,25);assert.equal(next.events.length,2);assert.equal(first.stock.cantidad,10);assert.equal(first.stock.reservedQty,1);assert.equal(first.stock.availableQty,9);
 assert.equal(new Set([...first.events,...next.events].map(e=>e.source+':'+e.id)).size,27);assert.ok([...first.events,...next.events].every(e=>e.codigo==='KDX'));
 assert.equal((await run('physical')).total,1);assert.equal((await run('reservation')).total,26);assert.equal((await run('all',999)).page,2);
 assert.equal((await run('reservation')).events[0].actor,'Operador');assert.equal((await kardex(kardexQuery({registro:other.id}))).total,1);
 assert.equal(await kardex(kardexQuery({registro:'000000000000000000000000'})),null);
});
