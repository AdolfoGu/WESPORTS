'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {validateRule,quotePromotions}=require('../src/services/pos-promotions');
const at=1000,id=n=>String(n).padStart(24,'0');
const rule=(over={})=>({id:id(1),name:'Temporada',scope:'all',target:null,bps:1000,priority:0,enabled:true,startsAt:500,endsAt:2000,...over});
const line=(over={})=>({id:id(10),qty:2,priceCents:12555,model:'M1',sku:'S1',brand:'B1',category:'C1',...over});
test('Promociones: vigencia inclusiva al inicio y exclusiva al final; desactivadas no aplican',()=>{
 const r=rule();
 for(const t of [499,2000])assert.equal(quotePromotions([line()],[r],t).total,25110n);
 for(const t of [500,1999])assert.equal(quotePromotions([line()],[r],t).total,22600n);
 assert.equal(quotePromotions([line()],[rule({enabled:false})],at).total,25110n);
});
test('Promociones: ámbitos exactos de producto, SKU, marca, categoría y todos',()=>{
 for(const [scope,target] of [['product','M1'],['sku','S1'],['brand','B1'],['category','C1']]){
  assert.equal(quotePromotions([line()],[rule({scope,target})],at).total,22600n);
  assert.equal(quotePromotions([line()],[rule({scope,target:'otro'})],at).total,25110n);
 }
 assert.equal(quotePromotions([line({sku:null})],[rule({scope:'sku',target:'M1'})],at).total,25110n);
});
test('Promociones: prioridad, porcentaje y desempate estable; no se acumulan',()=>{
 const a=rule({id:id(2),priority:2,bps:1000}),b=rule({id:id(3),priority:1,bps:5000}),c=rule({id:id(4),priority:2,bps:2000}),d=rule({id:id(1),priority:2,bps:2000});
 for(const rs of [[a,b,c,d],[d,c,b,a]]){
  const q=quotePromotions([line()],rs,at);
  assert.equal(q.lines[0].promotionId,d.id);assert.equal(q.lines[0].discountBps,2000);assert.equal(q.total,20088n);
 }
});
test('Promociones: cálculo por unidad, partidas mixtas y evidencia de regla',()=>{
 const q=quotePromotions([line(),line({id:id(11),sku:'S2',qty:3,priceCents:99})],[rule({scope:'sku',target:'S1'})],at);
 assert.equal(q.originalTotal,25407n);assert.equal(q.total,22897n);assert.equal(q.savings,2510n);
 assert.deepEqual(q.lines.map(l=>[l.source,l.promotionId,l.originalPriceCents,l.netPriceCents]),[['promotion',id(1),12555,11300],['none',null,99,99]]);
 assert.equal(quotePromotions([line({priceCents:1,qty:1})],[rule({bps:5000})],at).total,1n);
 assert.equal(quotePromotions([line()],[rule({bps:10000})],at).total,0n);
});
test('Promociones: descuento manual autorizado por capa superior reemplaza, no suma',()=>{
 const q=quotePromotions([line()],[rule({bps:5000})],at,{bps:1000,reason:'Autorización'});
 assert.equal(q.total,22600n);assert.equal(q.lines[0].source,'manual');assert.equal(q.lines[0].promotionId,null);assert.equal(q.lines[0].reason,'Autorización');
});
test('Promociones: rechaza reglas, partidas y parámetros inválidos',()=>{
 for(const o of [{bps:0},{bps:10001},{scope:'unknown'},{target:'X'},{startsAt:2000},{priority:-1},{enabled:'true'},{name:' '},{id:'x'}])assert.throws(()=>validateRule(rule(o)),TypeError);
 assert.throws(()=>quotePromotions([line()],[rule(),rule()],at),TypeError);
 for(const o of [{qty:0},{priceCents:-1},{priceCents:1.5},{id:'x'}])assert.throws(()=>quotePromotions([line(o)],[],at),TypeError);
 assert.throws(()=>quotePromotions([line(),line()],[],at),TypeError);
 assert.throws(()=>quotePromotions([line()],[],at,{bps:1000,reason:''}),TypeError);
 assert.throws(()=>quotePromotions([line()],[],NaN),TypeError);
});
