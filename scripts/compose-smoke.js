const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {execFileSync}=require('node:child_process');
const origin=process.env.WESPORTS_SMOKE_ORIGIN||'http://localhost:3000';
assert.equal(process.env.COMPOSE_PROJECT_NAME,'wesports-pg-ci','Sólo laboratorio de pruebas');
assert.ok(['http://localhost:3000','http://localhost:33001'].includes(origin),'Origen exclusivo del laboratorio');
async function main(){
 let cookie='',token='';
 async function req(route,method='GET',fields){
   const headers={};if(cookie)headers.Cookie=cookie;
   let body;if(fields){headers['Content-Type']='application/x-www-form-urlencoded';body=new URLSearchParams(fields);}
   const r=await fetch(origin+route,{method,headers,body,redirect:'manual',signal:AbortSignal.timeout(10000)});
   const set=r.headers.get('set-cookie');if(set)cookie=set.split(';')[0];
   const text=await r.text(),m=text.match(/name="_csrf" value="([a-f0-9]{64})"/);if(m)token=m[1];
   return {status:r.status,text,location:r.headers.get('location')};
 }
 let ready=false;
 for(let i=0;i<60;i++){try{if((await req('/')).status===200){ready=true;break;}}catch{}await delay(2000);}
 assert.ok(ready,'No inició la aplicación');
 assert.ok(token);
 const email='docker-smoke@example.test',password='Smoke-lab-Password-123!';
 assert.equal((await req('/signup','POST',{name:'Usuario Prueba',puesto:'Prueba',email,password,_csrf:token})).status,302);
 const login=await req('/index','POST',{email,password,_csrf:token});
 assert.equal(login.status,302);assert.equal(login.location,'/catalogo');
 assert.equal((await req('/profile')).status,200);
 assert.equal((await req('/dashboard')).status,200);
 // Reiniciar proceso real manteniendo el mismo secreto y volumen PostgreSQL.
 if(process.env.COMPOSE_PROJECT_NAME!=='wesports-pg-ci')throw Error('Reinicio de prueba permitido sólo en Compose CI');
 const authenticatedCookie=cookie;
 execFileSync('docker',['compose','restart','app'],{stdio:'inherit'});
 let restarted=false;
 for(let i=0;i<60;i++){try{const response=await fetch(origin+'/healthz',{signal:AbortSignal.timeout(3000)});if(response.ok){restarted=true;break;}}catch{}await delay(1000);}
 assert.ok(restarted,'La aplicación no regresó después del reinicio');
 assert.equal((await req('/profile')).status,200);
 assert.equal((await req('/dashboard')).status,200);
 assert.equal((await req('/logout','POST',{_csrf:token})).status,302);
 assert.equal((await fetch(origin+'/profile',{headers:{Cookie:authenticatedCookie},redirect:'manual'})).status,302);
 console.log('Sesión persistió al reiniciar el contenedor; cookie revocada tras logout.');
 assert.equal((await req('/profile')).status,302);
 console.log('Compose: registro, login, perfil, dashboard y logout correctos.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
