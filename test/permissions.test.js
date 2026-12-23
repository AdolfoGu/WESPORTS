const test=require('node:test'),assert=require('node:assert/strict');
const {roles,roleOf,can,requirePermission}=require('../src/permissions');
test('los roles explícitos separan ventas, pedidos, catálogo e inventario',()=>{
 for(const permission of ['catalog:write','inventory:write','sales:write','orders:write'])assert.equal(can({role:'admin'},permission),true);
 assert.equal(can({role:'admin'},'pos:discount'),true);
 assert.equal(can({role:'admin'},'pos:credit'),true);
 for(const role of ['ventas','almacen','consulta'])assert.equal(can({role},'pos:credit'),false);
 for(const role of ['ventas','almacen','consulta'])assert.equal(can({role},'pos:discount'),false);
 assert.equal(can({role:'ventas'},'orders:write'),true);
 assert.equal(can({role:'ventas'},'inventory:write'),false);
 assert.equal(can({role:'almacen'},'catalog:write'),true);
 assert.equal(can({role:'almacen'},'sales:write'),false);
 assert.equal(can({role:'consulta'},'orders:write'),false);
});
test('puesto, roles inválidos y cuentas históricas no elevan privilegios',()=>{
 for(const user of [null,{}, {puesto:'Administrador'},{role:'constructor'},{role:'__proto__'},{role:'Admin'}]) {
  assert.equal(roleOf(user),'consulta');assert.equal(can(user,'catalog:write'),false);
 }
 assert.deepEqual(roles,['admin','ventas','almacen','consulta']);
});
test('middleware aplica permiso aun con sesión autenticada',()=>{
 let status=0,passed=false;
 const response={status(n){status=n;return this},render(){}};
 requirePermission('sales:write')({user:{role:'consulta'}},response,()=>{passed=true});
 assert.equal(status,403);assert.equal(passed,false);
 requirePermission('sales:write')({user:{role:'ventas'}},response,()=>{passed=true});
 assert.equal(passed,true);
});
