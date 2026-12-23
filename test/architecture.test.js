const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../src');
const contract=require('./fixtures/routes-v1.3.2.json');
const modules=['auth','inventory','sales','orders','catalog','dashboard','movements','reports','assistant','pos'];
// El analizador debe preservar la misma comprobación en LF y CRLF.
const routeDeclarations=source=>source.split(/\r?\n/).filter(line=>/^router\.(get|post)\(/.test(line));
test('37 contratos históricos intactos, resumen y movimientos protegidos',()=>{
 const actual=[];
 const runtime=require('../src/routes');
 assert.equal(runtime.stack.length,modules.length);
 for(const [i,name] of modules.entries()){
  const source=fs.readFileSync(path.join(root,'routes',name+'.js'),'utf8');
  const registered=runtime.stack[i].handle.stack;
  const declarations=routeDeclarations(source);
  const lf=source.replace(/\r\n/g,'\n');
  assert.deepEqual(routeDeclarations(lf),declarations,name+' LF');
  assert.deepEqual(routeDeclarations(lf.replace(/\n/g,'\r\n')),declarations,name+' CRLF');
  assert.equal(registered.length,declarations.length);
  for(const [j,line] of declarations.entries()){
   const m=line.match(/^router\.(get|post)\('([^']+)',(.*)\);$/);
   assert.ok(m,line);
   const method=m[1].toUpperCase(),routePath=m[2];
   let rest=m[3],guards;
   if(rest.startsWith('passport.authenticate(')){
    assert.equal(rest,"passport.authenticate('local-signin',{successRedirect:'/catalogo',failureRedirect:'/',failureFlash:{type:'signinMessage',message:'Correo electrónico o contraseña incorrectos.'}})");
    guards=['passport'];
   }else{
    const end=rest.match(/(?:route\(controller\.\w+\)|controller\.\w+)$/);
    assert.ok(end,line);
    guards=rest.slice(0,end.index).split(',').map(s=>s.trim()).filter(Boolean);
    guards.push(end[0].startsWith('route(')?'route':'handler');
   }
   assert.equal(registered[j].route.path,routePath);
   assert.deepEqual(Object.keys(registered[j].route.methods),[method.toLowerCase()]);
   assert.equal(registered[j].route.stack.length,guards.length);
   actual.push({method,path:routePath,guards});
  }
 }
 const valuationRoute=actual.find(r=>r.path==='/inventario/valoracion');
 assert.deepEqual(valuationRoute,{method:'GET',path:'/inventario/valoracion',guards:['auth',"allowed('inventory:write')",'route']});
 actual.splice(actual.indexOf(valuationRoute),1);
 const planningRoute=actual.find(r=>r.path==='/inventario/planificacion');
 assert.deepEqual(planningRoute,{method:'GET',path:'/inventario/planificacion',guards:['auth',"allowed('inventory:write')",'route']});
 actual.splice(actual.indexOf(planningRoute),1);
 const workspaceRoutes=actual.filter(r=>r.path.startsWith('/pedidos/:id/gestion'));
 assert.deepEqual(workspaceRoutes,[{"method":"GET","path":"/pedidos/:id/gestion","guards":["auth","allowed('orders:write')","route"]},{"method":"POST","path":"/pedidos/:id/gestion/partidas","guards":["auth","allowed('orders:write')","route"]},{"method":"POST","path":"/pedidos/:id/gestion/partidas/:itemId/reserva","guards":["auth","allowed('orders:write')","route"]},{"method":"POST","path":"/pedidos/:id/gestion/estado","guards":["auth","allowed('orders:write')","route"]},{"method":"POST","path":"/pedidos/:id/gestion/partidas/:itemId/editar","guards":["auth","allowed('orders:write')","route"]},{"method":"POST","path":"/pedidos/:id/gestion/partidas/:itemId/eliminar","guards":["auth","allowed('orders:write')","route"]},{"method":"POST","path":"/pedidos/:id/gestion/conciliar","guards":["auth","allowed('orders:write')","route"]},{"method":"POST","path":"/pedidos/:id/gestion/liberar-historico","guards":["auth","allowed('orders:write')","route"]}]);
 for(const r of workspaceRoutes)actual.splice(actual.indexOf(r),1);
 const reservationRoutes=actual.filter(r=>r.path==='/pedidos/:id/reservas');
 assert.deepEqual(reservationRoutes,['GET','POST'].map(method=>({method,path:'/pedidos/:id/reservas',guards:['auth',"allowed('orders:write')",'route']})));
 for(const r of reservationRoutes)actual.splice(actual.indexOf(r),1);
 const added=actual.filter(r=>['/catalogo/carga','/catalogo/plantilla','/catalogo/clasificaciones','/catalogo/variantes/:id','/catalogo/galeria/:id','/catalogo/galeria/:id/accion','/catalogo/estado/:id'].includes(r.path));
 assert.deepEqual(added,[{method:'GET',path:'/catalogo/carga',guards:['auth',"allowed('catalog:write')",'handler']},{method:'GET',path:'/catalogo/plantilla',guards:['auth',"allowed('catalog:write')",'handler']},{method:'POST',path:'/catalogo/carga',guards:['auth',"allowed('catalog:write')",'acceptBulkUpload','csrf','route']},{method:'GET',path:'/catalogo/clasificaciones',guards:['auth',"allowed('catalog:write')",'route']},{method:'POST',path:'/catalogo/clasificaciones',guards:['auth',"allowed('catalog:write')",'route']},{method:'GET',path:'/catalogo/variantes/:id',guards:['auth',"allowed('catalog:write')",'route']},{method:'POST',path:'/catalogo/variantes/:id',guards:['auth',"allowed('catalog:write')",'route']},{method:'GET',path:'/catalogo/galeria/:id',guards:['auth',"allowed('catalog:write')",'route']},{method:'POST',path:'/catalogo/galeria/:id',guards:['auth',"allowed('catalog:write')",'acceptUpload','csrf','route']},{method:'POST',path:'/catalogo/galeria/:id/accion',guards:['auth',"allowed('catalog:write')",'route']},{method:'POST',path:'/catalogo/estado/:id',guards:['auth',"allowed('catalog:write')",'route']}]);
 for(let i=actual.length-1;i>=0;i--)if(added.includes(actual[i]))actual.splice(i,1);
 const promotionRoutes=actual.filter(r=>r.path.startsWith('/pos/promociones'));
 assert.deepEqual(promotionRoutes,[['GET','/pos/promociones'],['GET','/pos/promociones/nueva'],['GET','/pos/promociones/:id'],['POST','/pos/promociones'],['POST','/pos/promociones/:id']].map(([method,path])=>({method,path,guards:['auth',"allowed('pos:discount')",'route']})));
 for(const r of promotionRoutes)actual.splice(actual.indexOf(r),1);
 const customerRoutes=actual.filter(r=>r.path.startsWith('/pos/clientes'));
 assert.deepEqual(customerRoutes,[['GET','/pos/clientes'],['GET','/pos/clientes/:id'],['POST','/pos/clientes'],['POST','/pos/clientes/:id'],['POST','/pos/clientes/:id/abono']].map(([method,path])=>({method,path,guards:['auth',"allowed('pos:credit')",'route']})));
 for(const r of customerRoutes)actual.splice(actual.indexOf(r),1);
 const posRoutes=actual.filter(r=>r.path.startsWith('/pos'));
 assert.deepEqual(posRoutes,[['GET','/pos'],['POST','/pos/carrito/agregar'],['POST','/pos/carrito/:id'],['POST','/pos/vaciar'],['POST','/pos/confirmar'],['POST','/pos/escanear'],['GET','/pos/operaciones/:id'],['GET','/pos/caja'],['POST','/pos/caja/abrir'],['POST','/pos/caja/movimiento'],['POST','/pos/caja/cerrar'],['POST','/pos/operaciones/:id/devolver']].map(([method,path])=>({method,path,guards:['auth',"allowed('sales:write')",'route']})));
 for(const r of posRoutes)actual.splice(actual.indexOf(r),1);
 assert.equal(actual.length,42);
 assert.deepEqual(actual.slice(0,37),contract);
 assert.deepEqual(actual[37],{method:'GET',path:'/resumen',guards:['auth','route']});
 assert.deepEqual(actual[38],{method:'GET',path:'/movimientos',guards:['auth',"allowed('inventory:write')",'route']});
 assert.deepEqual(actual[39],{method:'GET',path:'/reportes',guards:['auth','route']});
 assert.deepEqual(actual[40],{method:'GET',path:'/asistente',guards:['auth','route']});
 assert.deepEqual(actual[41],{method:'POST',path:'/asistente',guards:['auth','route']});
 assert.equal(new Set(actual.map(r=>r.method+' '+r.path)).size,42);
});
test('controladores sin SQL y rutas sin reglas comerciales',()=>{
 for(const name of modules){
  const routes=fs.readFileSync(path.join(root,'routes',name+'.js'),'utf8');
  const controller=fs.readFileSync(path.join(root,'controllers',name+'.js'),'utf8');
  assert.doesNotMatch(routes,/\b(?:SELECT|INSERT INTO|UPDATE inventory|DELETE FROM)\b|req\.body|req\.user|\.query\(/);
  assert.doesNotMatch(controller,/\b(?:SELECT|INSERT INTO|UPDATE inventory|DELETE FROM)\b|\.query\(/);
 }
 const service=fs.readFileSync(path.join(root,'services/sales.js'),'utf8');
 assert.doesNotMatch(service,/\.query\(|SELECT |INSERT INTO |UPDATE inventory|DELETE FROM /);
});
test('fachadas históricas conservan los mismos objetos y validadores',()=>{
 const repos=require('../src/repositories');
 for(const [file,key] of [['users','user'],['inventory','inventory'],['orders','orders'],['items','items'],['catalog','images'],['sales','sales']]){
  assert.equal(repos[key],require('../src/repositories/'+file)[key]);
 }
 const sec=require('../src/security');
 assert.equal(sec.validId,require('../src/validators/identity').validId);
 assert.equal(sec.safeImageName,require('../src/validators/image').safeImageName);
 assert.equal(sec.csrf,require('../src/middleware/request-security').csrf);
 assert.equal(require('../src/services/sales').BusinessError,require('../src/errors/business-error').BusinessError);
 assert.equal(require('../src/services/sales').quantity,require('../src/validators/quantity').quantity);
});
