const {Pool,types}=require('pg');
// La base limita todas las cantidades bigint a enteros representables en JS.
types.setTypeParser(20,value=>{const n=Number(value);if(!Number.isSafeInteger(n))throw Error('bigint fuera de rango');return n;});
let pool;
function getPool(){
 if(!pool){
  const config=process.env.DATABASE_URL?{connectionString:process.env.DATABASE_URL}:{
    host:process.env.PGHOST||'postgres',port:Number(process.env.PGPORT||5432),
    database:process.env.PGDATABASE||'wesports',user:process.env.PGUSER||'wesports_app',password:process.env.PGPASSWORD
  };
  if(!process.env.DATABASE_URL&&!config.password)throw Error('Configura PGPASSWORD');
  pool=new Pool({...config,max:10,connectionTimeoutMillis:5000,idleTimeoutMillis:30000,options:'-c search_path=wesports,pg_catalog'});
  pool.on('error',e=>console.error('Error de conexión PostgreSQL:',e.code||e.name));
 }
 return pool;
}
async function connect(){
 const result=await getPool().query('SELECT max(version) AS version FROM schema_version');
 if(![16,17,18,19,20,21].includes(Number(result.rows[0]?.version)))throw Error('Esquema PostgreSQL incompatible: aplica db/002-sessions.sql db/003-rate-limits.sql y db/004-inventory-sales.sql y db/005-product-metadata.sql y db/006-classifications.sql y db/007-product-variants.sql y db/008-variant-inventory.sql y db/009-product-gallery.sql y db/010-product-lifecycle.sql y db/011-stock-reservations.sql y db/012-order-reservations.sql y db/013-order-item-allocations.sql y db/014-order-ready.sql y db/015-pos-payments.sql y db/016-pos-discounts.sql y, para promociones, db/017-pos-promotions.sql y db/018-pos-quantity-promotions.sql y db/019-pos-cash.sql y db/020-pos-refunds.sql y db/021-pos-customers-credit.sql como propietario.');
}
connect.query=(text,values)=>getPool().query(text,values);
connect.transaction=async fn=>{
 const client=await getPool().connect();
 let broken;
 try{await client.query('BEGIN');const result=await fn(client);await client.query('COMMIT');return result;}
 catch(e){try{await client.query('ROLLBACK');}catch(rollbackError){broken=rollbackError;}throw e;}
 finally{client.release(broken);}
};
connect.close=async()=>{if(pool){const current=pool;pool=undefined;await current.end();}};
module.exports=connect;
