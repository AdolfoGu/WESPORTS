const db=require('./database');
const {app,sessionStore,limiter}=require('./app');
async function start(){
 await db();
 await sessionStore.prune();await limiter.prune();
 setInterval(()=>sessionStore.prune().catch(e=>console.error('Error de limpieza de sesiones:',e.code||e.name)),15*60*1000).unref();
 setInterval(()=>limiter.prune().catch(e=>console.error('Error de limpieza de límites:',e.code||e.name)),15*60*1000).unref();
 app.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('WeSports iniciado'));
}
if(require.main===module)start().catch(()=>{console.error('No se pudo iniciar WeSports');process.exitCode=1;});
module.exports=app;
