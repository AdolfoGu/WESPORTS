const test=require('node:test'),assert=require('node:assert/strict');
test('Valoración exacta, parcial, reservas y margen negativo',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t),{inventory}=require('../src/repositories'),{valuation}=require('../src/repositories/valuation');
 let v=await valuation();assert.equal(v.length,3);assert.ok(v.every(x=>x.units==='0'&&x.marginPercent===null&&x.costCents==='0'));
 const a=await inventory.create({codigo:'A',descripcion:'Ambos',cantidad:10,costCents:25000,priceCents:45000});
 await inventory.create({codigo:'B',descripcion:'Sin costo',cantidad:5,costCents:null,priceCents:30000});
 await inventory.create({codigo:'C',descripcion:'Sin precio',cantidad:3,costCents:10000,priceCents:null});
 await inventory.create({codigo:'D',descripcion:'Cero registrado',cantidad:2,costCents:0,priceCents:0});
 const actor='111111111111111111111111';await db.query("INSERT INTO users(id,name,puesto,email,password_hash) VALUES($1,'Test','Test','valuation@example.test','test')",[actor]);
 await db.transaction(async c=>{await require('../src/repositories/movements').context(c,{actor,reason:'Reserva de prueba'});await c.query('UPDATE inventory SET reserved_qty=4,stock_revision=stock_revision+1 WHERE id=$1',[a.id]);});
 const [p,r,d]=await valuation();assert.equal(p.units,'20');assert.equal(p.missingCostUnits,'5');assert.equal(p.missingPriceUnits,'3');assert.equal(p.missingComparableUnits,'8');assert.equal(p.costCents,'280000');assert.equal(p.potentialCents,'600000');assert.equal(p.marginCents,'200000');assert.equal(p.marginPercent,'44.4');
 assert.equal(r.units,'4');assert.equal(r.costCents,'100000');assert.equal(r.potentialCents,'180000');assert.equal(r.marginCents,'80000');
 assert.equal(d.units,'16');assert.equal(d.costCents,'180000');assert.equal(d.potentialCents,'420000');assert.equal(d.marginCents,'120000');
 assert.equal(BigInt(p.costCents),BigInt(r.costCents)+BigInt(d.costCents));
 await inventory.create({codigo:'LOSS',descripcion:'Pérdida',cantidad:100,costCents:10000,priceCents:1000});
 v=await valuation();assert.equal(v[0].marginCents,'-700000');assert.equal(v[0].marginPercent,'-127.3');
 await inventory.create({codigo:'BIG',descripcion:'Precisión',cantidad:9007199254740991,costCents:999999999,priceCents:999999999});
 v=await valuation();assert.equal(v[0].costCents,(1280000n+9007199254740991n*999999999n).toString());
});
