// Verificación offline. Ejecutar sin escritores concurrentes.
const fs=require('node:fs/promises'),path=require('node:path'),{createHash}=require('node:crypto');
const db=require('../database'),{uploadsDir}=require('../config/paths');
const tables=['users','product_categories','product_brands','catalog','product_images','product_variants','inventory','orders','order_items','sales','inventory_movements','inventory_reservation_events','order_stock_reservations','order_reservation_events','order_item_allocations','order_item_allocation_events','order_state_events','pos_receipts','pos_receipt_lines'];
async function verify(){
 await db();
 try{
  const result=await db.transaction(async c=>{
   await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const schema=(await c.query('SELECT max(version) AS version FROM schema_version')).rows[0].version;
   const selectedTables=schema>=17?[...tables,'pos_promotion_revisions']:tables;
   if(schema>=19)selectedTables.push('pos_cash_sessions','pos_cash_entries');
   if(schema>=20)selectedTables.push('pos_refunds');
   if(schema>=21)selectedTables.push('pos_customers','pos_credit_entries');
   const counts={};for(const table of selectedTables)counts[table]=(await c.query('SELECT count(*)::text AS n FROM '+table)).rows[0].n;
   const images=(await c.query('SELECT filename,size FROM catalog UNION ALL SELECT filename,size FROM product_images ORDER BY filename')).rows;
   // Huella determinista del contenido RC6, no sólo conteo de registros.
   await c.query("SET LOCAL TIME ZONE 'UTC'");
   const orderDigests={};
   const digestTables=[['orders','id'],['order_items','id'],['order_stock_reservations','order_id,inventory_id'],['order_item_allocations','item_id,inventory_id'],['order_item_allocation_events','id'],['order_state_events','id'],['pos_receipts','id'],['pos_receipt_lines','sale_id'],['sales','id']];
   if(schema>=17)digestTables.push(['product_categories','name'],['product_brands','name'],['pos_promotion_revisions','promotion_id,revision']);
   if(schema>=19)digestTables.push(['pos_cash_sessions','id'],['pos_cash_entries','id']);
   if(schema>=20)digestTables.push(['pos_refunds','id']);
   if(schema>=21)digestTables.push(['pos_customers','id'],['pos_credit_entries','id']);
   for(const [table,key] of digestTables){
    const digest=(await c.query("SELECT encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(row_to_json(x)::text,'UTF8')),'hex'),'' ORDER BY "+key+"),''),'UTF8')),'hex') AS digest FROM "+table+" x")).rows[0].digest;
    orderDigests[table]=digest;
   }
   return {schema,counts,images,orderDigests};
  });
  const entries=await fs.readdir(uploadsDir,{withFileTypes:true});
  const names=entries.map(x=>x.name).sort(),expected=result.images.map(x=>x.filename).sort();
  if(entries.some(x=>!x.isFile())||JSON.stringify(names)!==JSON.stringify(expected))throw Error('Catálogo y directorio de imágenes no coinciden; revisar archivos faltantes, huérfanos o no regulares.');
  const hash=createHash('sha256');
  for(const image of result.images){
   if(!/^[a-zA-Z0-9_-]+\.(?:png|jpe?g)$/i.test(image.filename))throw Error('Nombre de imagen no admitido.');
   const file=path.join(uploadsDir,image.filename),stat=await fs.lstat(file);
   if(!stat.isFile()||stat.size!==Number(image.size)||stat.size>5*1024*1024)throw Error('Tamaño o tipo de archivo inconsistente.');
   hash.update(JSON.stringify([image.filename,stat.size,createHash('sha256').update(await fs.readFile(file)).digest('hex')])+'\n');
  }
  return {schema:result.schema,counts:result.counts,orderDigests:result.orderDigests,images:expected.length,imageDigest:hash.digest('hex')};
 }finally{await db.close();}
}
if(require.main===module)verify().then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error('Verificación fallida:',e.code||e.message);process.exitCode=1;});
module.exports={verify};
