'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),ejs=require('ejs');
const form=require('../src/services/pos-promotion-form');
const id='a'.repeat(24),uuid='12345678-1234-1234-1234-123456789abc';
const body={name:'Temporada',percent:'15.25',priority:'10',enabled:'1',targetKey:'all',revision:'0',startsAt:'2026-12-23T10:00',endsAt:'2026-12-31T23:59'};
test('Formulario: porcentaje exacto, hora CDMX y objetivos de identidad estable',()=>{
 const {rule,expectedRevision}=form.parse(body);
 assert.equal(expectedRevision,0);assert.equal(rule.bps,1525);assert.equal(rule.target,null);
 assert.equal(new Date(rule.startsAt).toISOString(),'2026-12-23T16:00:00.000Z');
 assert.equal(form.localDate(rule.startsAt),body.startsAt);
 for(const [scope,target] of [['product',id],['sku',id],['brand',uuid],['category',uuid]]){
  const r=form.parse({...body,targetKey:scope+':'+target}).rule;
  assert.equal(r.scope,scope);assert.equal(r.target,target);
 }
});
test('Formulario: fechas inválidas, porcentajes y objetivos manipulados rechazados',()=>{
 for(const o of [{percent:'100.01'},{percent:'0'},{percent:'1e1'},{priority:'1001'},{targetKey:'product:nombre'},{targetKey:'all:extra'},{startsAt:'2026-02-30T10:00'},{startsAt:'2022-12-23T10:00'},{startsAt:'2026-12-23T25:00'},{endsAt:body.startsAt},{revision:'-1'},{enabled:'true'}])
  assert.throws(()=>form.parse({...body,...o}),{status:400});
});
test('Estado: límites de vigencia y desactivación',()=>{
 const r=form.parse(body).rule;
 assert.equal(form.state(r,r.startsAt-1),'scheduled');
 assert.equal(form.state(r,r.startsAt),'active');
 assert.equal(form.state(r,r.endsAt),'expired');
 assert.equal(form.state({...r,enabled:false},r.startsAt),'inactive');
});
test('Vista previa y editor: navegación por rol, escape, CSRF y guardado bloqueado',async()=>{
 const render=(file,locals)=>ejs.renderFile(path.join(__dirname,'../src/views',file+'.ejs'),{user:{id,name:'Admin',role:'admin'},can:()=>true,csrfToken:'a'.repeat(64),signinMessage:[],signupMessage:[],successMessage:[],form,...locals});
 const rule={...form.parse({...body,name:'<script>bad</script>'}).rule,id:null,revision:0};
 const locals={rule,revisions:[],q:'',selected:'all',options:[],action:'/pos/promociones'};
 const preview=await render('pos-promotion-editor',{...locals,ready:false});
 assert.match(preview,/Vista previa/);assert.match(preview,/type="submit" class="button" disabled/);
 assert.match(preview,/name="_csrf" value="[a-f0-9]{64}"/);
 assert.match(preview,/&lt;script&gt;bad&lt;\/script&gt;/);assert.doesNotMatch(preview,/<script>bad<\/script>/);
 const editor=await render('pos-promotion-editor',{...locals,ready:true,options:[{scope:'sku',id,label:'SKU-1'}]});
 assert.match(editor,/value="sku:a{24}"/);assert.doesNotMatch(editor,/type="submit" class="button" disabled/);
 const list={ready:false,filter:'all',counts:{all:0,active:0,scheduled:0,expired:0,inactive:0},records:[]};
 assert.match(await render('pos-promotions',list),/href="\/pos\/promociones"/);
 assert.doesNotMatch(await render('pos-promotions',{...list,can:()=>false}),/class="nav-item active"[^>]*>[^<]*Promociones/);
});
