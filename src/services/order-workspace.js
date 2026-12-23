const repo=require('../repositories/order-workspace');
const {classify}=require('./order-reconciliation');
const {can}=require('../permissions');
const {validId}=require('../validators/identity');
const {BusinessError}=require('../errors/business-error');
const sum=(rows,k)=>rows.reduce((n,r)=>n+BigInt(r[k]),0n);
function summarize(data){
 const lines=data.lines.map(l=>{
  const requested=BigInt(l.requested),assigned=BigInt(l.assigned);
  if(assigned>requested)throw new BusinessError(409,'El pedido requiere revisión de integridad.');
  const pending=requested-assigned;
  const maxReserve=l.stockId?String([requested,assigned+BigInt(l.available??0)].reduce((a,b)=>a<b?a:b)):'0';
  return {...l,maxReserve,pending:String(pending),coverage:assigned===0n?'none':pending===0n?'full':'partial',canReserve:!!l.stockId&&!l.archived&&l.assigned===l.assignedToStock};
 });
 const holds=data.holds.map(h=>{
  const unassigned=BigInt(h.held)-BigInt(h.assigned);
  if(unassigned<0n)throw new BusinessError(409,'El pedido requiere revisión de integridad.');
  return {...h,unassigned:String(unassigned)};
 });
 const requested=sum(lines,'requested'),assigned=sum(lines,'assigned'),held=sum(holds,'held'),allocated=sum(holds,'assigned');
 if(assigned!==allocated||held<assigned)throw new BusinessError(409,'El pedido requiere revisión de integridad.');
 const pending=requested-assigned,unassigned=held-assigned;
 const historical=holds.filter(h=>BigInt(h.unassigned)>0n).map(h=>({...h,diagnosis:classify({...h,quantity:h.unassigned},lines.map(l=>({id:l.id,code:l.code,size:l.size,requested:l.pending})))}));
 for(const h of historical)h.candidates=lines.filter(l=>l.stockId===h.stockId&&BigInt(l.pending)>0n&&l.assigned===l.assignedToStock).map(l=>({id:l.id,code:l.code,size:l.size,prior:l.assignedToStock,max:String(BigInt(l.pending)<BigInt(h.unassigned)?BigInt(l.pending):BigInt(h.unassigned))}));
 const state=data.order.state??'pending';
 const allowedStates=state==='draft'?['pending','cancelled']:state==='pending'?[...(held===0n?['draft']:[]),...(requested>0n&&pending===0n&&unassigned===0n?['preparing']:[]),'cancelled']:state==='preparing'?['pending',...(requested>0n&&pending===0n&&unassigned===0n?['ready']:[]),'cancelled']:state==='ready'?['preparing','cancelled']:[];
 // Present all states without changing the transition rules. Reasons derive from
 // the same read-only snapshot as coverage; the database still enforces writes.
 const stateOptions=['draft','pending','preparing','ready','cancelled'].map(value=>{
  const allowed=allowedStates.includes(value),current=value===state;
  let reason='';
  if(current)reason='Estado actual.';
  else if(!allowed){
   if(state==='cancelled')reason='El pedido cancelado no puede reabrirse.';
   else if(value==='draft'&&state==='pending')reason='Libera todas las reservas del pedido antes de volver a borrador.';
   else if(value==='preparing'&&state==='pending'){
    const missing=[];
    if(requested===0n)missing.push('Agrega productos al pedido.');
    if(pending>0n)missing.push(pending===1n?'Falta 1 unidad por reservar o vincular.':'Faltan '+pending+' unidades por reservar o vincular.');
    if(unassigned>0n)missing.push(unassigned===1n?'Hay 1 unidad reservada sin asignar.':'Hay '+unassigned+' unidades reservadas sin asignar.');
    reason=missing.join(' ');
   }else if(state==='draft'&&value==='preparing')reason='Cambia primero a Pendiente.';
   else if(value==='ready')reason=state==='preparing'?'Completa las reservas antes de marcar listo para entregar.':'Cambia primero a En preparación.';
   else if(state==='ready'&&['draft','pending'].includes(value))reason='Vuelve primero a En preparación.';
   else if(state==='preparing'&&value==='draft')reason='Vuelve primero a Pendiente y libera sus reservas.';
   else reason='Transición no permitida desde el estado actual.';
  }
  return {value,allowed,current,reason};
 });
 return {order:{...data.order,state},allowedStates,stateOptions,lines,historical,events:data.events,reservationEvents:data.reservationEvents,stateEvents:data.stateEvents??[],totals:{requested:String(requested),assigned:String(assigned),held:String(held),unassigned:String(unassigned),pending:String(pending),percent:requested===0n?0:Number(assigned*10000n/requested)/100},coverage:requested===0n?'empty':assigned===0n?'none':pending===0n?'full':'partial',needsReconciliation:unassigned>0n};
}
async function workspace(user,orderId,deps=repo){
 if(!validId(user?.id)||!can(user,'orders:write'))throw new BusinessError(403,'Sin permiso para administrar pedidos.');
 if(!validId(orderId))throw new BusinessError(400,'Pedido inválido.');
 return summarize(await deps.read(orderId,user.id));
}
module.exports={workspace,summarize};
