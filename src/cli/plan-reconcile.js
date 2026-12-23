const db=require('../database');
const {planReconciliation}=require('../repositories/reconciliation');
async function main(){
 if(process.argv.length!==2)throw Error('Este comando solo admite diagnóstico sin argumentos.');
 try{await db();const report=await planReconciliation();console.log(JSON.stringify(report,null,2));if(report.critical)process.exitCode=2;}
 finally{await db.close();}
}
if(require.main===module)main().catch(e=>{console.error('Plan no completado:',e.code||e.name);process.exitCode=1;});
