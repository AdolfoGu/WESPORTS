const test=require('node:test');
const assert=require('node:assert/strict');
const {sameUser,own,csrf,safeImageName,validPassword,validId,validEmail,originGuard}=require('../src/security');
const id='0123456789abcdef01234567', other='abcdef0123456789abcdef01';
function response(){return {code:0,render(){return this;},sendStatus(n){this.code=n;return this;},status(n){this.code=n;return this;},send(){return this;}}}
test('validación de identificadores y contraseñas',()=>{
 assert.equal(validId(id),true);assert.equal(validId({$ne:null}),false);
 assert.equal(validPassword('short'),false);assert.equal(validPassword('123456789012'),true);
 assert.equal(validPassword('á'.repeat(40)),false);assert.equal(validEmail({$ne:null}),false);
});
test('perfil de otro usuario se rechaza',()=>{
 const res=response();sameUser({params:{id:other},user:{id}},res,()=>assert.fail());assert.equal(res.code,404);
});
test('propiedad consultada en la base, no sólo sesión',async()=>{
 const res=response();let query;
 await own({exists:async q=>{query=q;return false;}})({params:{id:other},user:{id}},res,()=>assert.fail());
 assert.deepEqual(query,{_id:other,Usuario:id});assert.equal(res.code,404);
});
test('propietario autorizado',async()=>{
 let passed=false;await own({exists:async()=>true})({params:{id},user:{id}},response(),()=>passed=true);assert.equal(passed,true);
});
test('CSRF rechaza solicitudes sin token o token Unicode',()=>{
 for(const token of [undefined,'á'.repeat(64),'b'.repeat(64)]){
 const res=response();csrf({method:'POST',body:{_csrf:token},session:{csrfToken:'a'.repeat(64)}},res,()=>assert.fail());assert.equal(res.code,403);}
});
test('CSRF acepta token correcto',()=>{
 let passed=false;csrf({method:'POST',body:{_csrf:'a'.repeat(64)},session:{csrfToken:'a'.repeat(64)}},response(),()=>passed=true);assert.equal(passed,true);
});
test('origen cruzado rechazado',()=>{
 const res=response();originGuard({method:'POST',get:k=>k==='Origin'?'https://invalid.example':null},res,()=>assert.fail());assert.equal(res.code,403);
});
test('archivos activos y MIME falsos no se admiten',()=>{
 assert.equal(safeImageName(Buffer.from('<html>'),'image/png'),null);
 assert.equal(safeImageName(Buffer.from([255,216,255]),'image/jpeg'),'.jpg');
 assert.equal(safeImageName(Buffer.from([255,216,255]),'text/html'),null);
});

test('Origen local: alias exactos y rechazo cross-site',()=>{
 const previous=process.env.APP_ORIGIN;
 try{
  for(const config of ['http://localhost:3000','http://127.0.0.1:3000','https://empresa.example']){
   process.env.APP_ORIGIN=config;
   for(const origin of ['http://localhost:3000','http://127.0.0.1:3000','http://localhost:3001','http://127.0.0.1.evil.test:3000','null','https://empresa.example']){
    let passed=false;const res=response();originGuard({method:'POST',get:k=>k==='Origin'?origin:null},res,()=>passed=true);
    assert.equal(passed,config===origin||([config,origin].every(x=>['http://localhost:3000','http://127.0.0.1:3000'].includes(x))));
   }
   const res=response();originGuard({method:'POST',get:k=>k==='Origin'?config:k==='Sec-Fetch-Site'?'cross-site':null},res,()=>assert.fail());assert.equal(res.code,403);
  }
 }finally{if(previous===undefined)delete process.env.APP_ORIGIN;else process.env.APP_ORIGIN=previous;}
});
