const assert=require('node:assert/strict'),{randomBytes}=require('crypto'),fs=require('fs/promises'),path=require('path');
async function setup(t,{version=16}={}){
 // Sólo un servidor local de laboratorio con credenciales de CI. Jamás DATABASE_URL real.
 assert.equal(process.env.WESPORTS_PG_TEST,'1');
 assert.ok(process.env.PG_TEST_PASSWORD);
 const {Pool}=require('pg'),name='wesports_test_'+randomBytes(12).toString('hex');
 const config={host:'127.0.0.1',port:5432,user:'wesports_test',password:process.env.PG_TEST_PASSWORD};
 const admin=new Pool({...config,database:'postgres'});
 try{await admin.query('CREATE DATABASE '+name);}catch(e){await admin.end();throw e;}
 delete process.env.DATABASE_URL;
 process.env.PGHOST=config.host;process.env.PGPORT='5432';process.env.PGUSER=config.user;process.env.PGPASSWORD=config.password;process.env.PGDATABASE=name;
 const db=require('../../src/database');
 t.after(async()=>{await db.close();try{await admin.query('DROP DATABASE '+name+' WITH (FORCE)');}finally{await admin.end();}});
 await db.query(await fs.readFile(path.join(__dirname,'../../db/001-initial.sql'),'utf8'));
 if(version>=2)await db.query(await fs.readFile(path.join(__dirname,'../../db/002-sessions.sql'),'utf8'));
 if(version>=3)await db.query(await fs.readFile(path.join(__dirname,'../../db/003-rate-limits.sql'),'utf8'));
 if(version>=4)await db.query(await fs.readFile(path.join(__dirname,'../../db/004-inventory-sales.sql'),'utf8'));
 if(version>=5)await db.query(await fs.readFile(path.join(__dirname,'../../db/005-product-metadata.sql'),'utf8'));
 if(version>=6)await db.query(await fs.readFile(path.join(__dirname,'../../db/006-classifications.sql'),'utf8'));
 if(version>=7)await db.query(await fs.readFile(path.join(__dirname,'../../db/007-product-variants.sql'),'utf8'));
 if(version>=8)await db.query(await fs.readFile(path.join(__dirname,'../../db/008-variant-inventory.sql'),'utf8'));
 if(version>=9)await db.query(await fs.readFile(path.join(__dirname,'../../db/009-product-gallery.sql'),'utf8'));
 if(version>=10)await db.query(await fs.readFile(path.join(__dirname,'../../db/010-product-lifecycle.sql'),'utf8'));
 if(version>=11)await db.query(await fs.readFile(path.join(__dirname,'../../db/011-stock-reservations.sql'),'utf8'));
 if(version>=12)await db.query(await fs.readFile(path.join(__dirname,'../../db/012-order-reservations.sql'),'utf8'));
 if(version>=13)await db.query(await fs.readFile(path.join(__dirname,'../../db/013-order-item-allocations.sql'),'utf8'));
 if(version>=14)await db.query(await fs.readFile(path.join(__dirname,'../../db/014-order-ready.sql'),'utf8'));
 if(version>=15)await db.query(await fs.readFile(path.join(__dirname,'../../db/015-pos-payments.sql'),'utf8'));
 if(version>=16){await db.query(await fs.readFile(path.join(__dirname,'../../db/016-pos-discounts.sql'),'utf8'));await db();}
 return db;
}
module.exports={setup};
