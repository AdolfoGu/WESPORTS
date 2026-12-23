const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {payments}=require('../src/services/pos-payments');
test('POS pagos en centavos: efectivo, tarjeta, transferencia, mixto y cambio',()=>{
 assert.deepEqual(payments(68000n,{cash:'500',card:'200'}),{total:68000,cash:50000,card:20000,transfer:0,change:2000});
 assert.equal(payments(68000n,{card:'680'}).change,0);
 assert.equal(payments(68000n,{transfer:'680'}).change,0);
 assert.equal(payments(0n,{}).total,0);
 assert.throws(()=>payments(68000n,{cash:'679.99'}),{status:400});
 assert.throws(()=>payments(68000n,{card:'680.01'}),{status:400});
 for(const cash of ['-1','1.001','1e3','1,000',' 1',1,'10000000'])assert.throws(()=>payments(1n,{cash}),{status:400});
 assert.throws(()=>payments(1000000000n,{cash:'1'}),{status:409});
});
test('Migración 14 a 15 repetible, conserva ventas previas y rechaza pagos sin partidas',{skip:process.env.WESPORTS_PG_TEST!=='1',timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t,{version:14});
 const uid='1'.repeat(24),sid='2'.repeat(24);
 await db.query("INSERT INTO users(id,name,puesto,email,password_hash,role) VALUES($1,'Test','CI','migration@example.test','test','ventas')",[uid]);
 await db.query("INSERT INTO sales(id,cantidad,modelo,fecha,user_id,status) VALUES($1,1,'LEGACY','histórica',$2,'legacy')",[sid,uid]);
 const before=(await db.query('SELECT * FROM sales')).rows;
 await assert.rejects(db(),/015-pos-payments/);
 const sql=await fs.readFile(path.join(__dirname,'../db/015-pos-payments.sql'),'utf8');
 await db.query(sql);await db.query(sql);
 assert.equal((await db.query('SELECT max(version) AS v FROM schema_version')).rows[0].v,15);
 await db.query(await fs.readFile(path.join(__dirname,'../db/016-pos-discounts.sql'),'utf8'));await db();
 assert.deepEqual((await db.query('SELECT * FROM sales')).rows,before);
 assert.equal((await db.query('SELECT count(*) AS n FROM pos_receipts')).rows[0].n,0);
 assert.equal((await db.query('SELECT max(version) AS v FROM schema_version')).rows[0].v,16);
 await assert.rejects(db.query('INSERT INTO pos_receipts(id,user_id,registered_at,total_cents,cash_received_cents,card_cents,transfer_cents,change_cents) VALUES($1,$2,now(),100,100,0,0,0)',['3'.repeat(24),uid]),{code:'23514'});
});
