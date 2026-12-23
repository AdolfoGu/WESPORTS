const db=require('../database');
const {auditIntegrity}=require('../repositories/integrity');
async function main(){
 try{await db();const report=await auditIntegrity();console.log(JSON.stringify(report,null,2));if(report.critical>0)process.exitCode=2;}
 finally{await db.close();}
}
if(require.main===module)main().catch(e=>{console.error('Auditoría no completada:',e.code||e.name);process.exitCode=1;});
