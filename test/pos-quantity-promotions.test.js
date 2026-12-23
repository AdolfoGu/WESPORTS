'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {quoteQuantity,validateQuantityRule}=require('../src/services/pos-quantity-promotions');
const line=(qty,priceCents=10000)=>({qty,priceCents});
test('Cantidad: 2x1 repetible, sobrantes a precio normal y umbral mínimo',()=>{
 const rule={kind:'bundle',buy:2,pay:1};
 for(const [qty,total] of [[1,10000n],[2,10000n],[3,20000n],[4,20000n],[5,30000n]]){
  const q=quoteQuantity(line(qty),rule);assert.equal(q.total,total);
  assert.equal(q.segments.reduce((s,x)=>s+x.qty,0),qty);
 }
});
test('Cantidad: 3x2 y NxM conservan unidades y precios sin promedios',()=>{
 const q=quoteQuantity(line(7,12555),{kind:'bundle',buy:3,pay:2});
 assert.equal(q.total,62775n);assert.equal(q.savings,25110n);assert.equal(q.groups,2);
 assert.deepEqual(q.segments,[{kind:'regular',qty:5,unitPriceCents:12555},{kind:'discounted',qty:2,unitPriceCents:0}]);
 assert.equal(quoteQuantity(line(12),{kind:'bundle',buy:5,pay:3}).total,80000n);
});
test('Cantidad: segunda unidad al 50%, repetible y redondeo al centavo',()=>{
 const q=quoteQuantity(line(5,999),{kind:'nth',every:2,bps:5000});
 assert.equal(q.total,3997n);assert.equal(q.savings,998n);
 assert.equal(q.segments[1].unitPriceCents,500);
});
test('Cantidad: volumen aplica a todas las unidades sólo al alcanzar mínimo',()=>{
 const r={kind:'volume',minimum:5,bps:2000};
 assert.equal(quoteQuantity(line(4),r).total,40000n);
 assert.equal(quoteQuantity(line(5),r).total,40000n);
 assert.equal(quoteQuantity(line(6),r).total,48000n);
});
test('Cantidad: sin regla y precios cero, cálculo exacto incluso con grandes cantidades',()=>{
 assert.equal(quoteQuantity(line(2)).total,20000n);
 assert.equal(quoteQuantity(line(5,0),{kind:'bundle',buy:2,pay:1}).total,0n);
 const qty=Number.MAX_SAFE_INTEGER;
 const q=quoteQuantity(line(qty,999999999),{kind:'bundle',buy:3,pay:2});
 assert.equal(q.originalTotal,BigInt(qty)*999999999n);
 assert.equal(q.total,BigInt(qty-Math.floor(qty/3))*999999999n);
 assert.equal(q.segments.reduce((s,x)=>s+x.qty,0),qty);
});
test('Cantidad: rechaza cantidades, precios y parámetros inválidos',()=>{
 for(const r of [{kind:'bundle',buy:2,pay:2},{kind:'bundle',buy:1,pay:0},{kind:'nth',every:2,bps:0},{kind:'nth',every:1,bps:5000},{kind:'volume',minimum:1,bps:1000},{kind:'volume',minimum:5,bps:10001},{kind:'otro'},null])
  assert.throws(()=>validateQuantityRule(r),TypeError);
 for(const l of [line(0),line(1.5),line(1,-1),line(1,1.5),line(Number.MAX_SAFE_INTEGER+1)])
  assert.throws(()=>quoteQuantity(l),TypeError);
});
