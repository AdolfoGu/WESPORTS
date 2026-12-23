const db=require('../database');
const {reconcileSku}=require('../repositories/reconciliation');
async function main(){
 const [stockId,variantId,actorId,token,confirmation,...rest]=process.argv.slice(2);
 if(rest.length||!confirmation)throw Error('Uso: npm run reconcile:sku -- STOCK_ID VARIANT_ID ADMIN_ID TOKEN CONFIRMAR');
 try{await db();console.log(JSON.stringify(await reconcileSku({stockId,variantId,actorId,token,confirmation}),null,2));}
 finally{await db.close();}
}
if(require.main===module)main().catch(e=>{console.error(e.status?e.message:'Conciliación no completada: '+(e.code||e.name));process.exitCode=e.status===409?2:1;});
