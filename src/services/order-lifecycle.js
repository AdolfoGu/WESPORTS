const db=require('../database');
const {row,rows}=require('../repositories/common');
const {lockIdentity}=require('../repositories/product-identity');
const {setHeldInTransaction}=require('./order-reservations');
const {can}=require('../permissions');
const {id,quantity}=require('../validators/quantity');
const {text}=require('../validators/business');
const {BusinessError}=require('../errors/business-error');
const movements=require('../repositories/movements');
const states=['draft','pending','preparing','ready','cancelled'];
const lock=(c,orderId,owner)=>row('SELECT id,operational_state FROM orders WHERE id=$1 AND user_id=$2 FOR UPDATE',[orderId,owner],c);
function authorize(user,orderId){if(!can(user,'orders:write'))throw new BusinessError(403,'Sin permiso para administrar pedidos.');id(user.id);id(orderId);}
async function writeState(c,user,orderId,state,reason){
 await movements.context(c,{actor:user.id,reason});
 await c.query('UPDATE orders SET operational_state=$2 WHERE id=$1',[orderId,state]);
}
async function transition(user,{orderId,expectedState,state,reason,confirm}){
 authorize(user,orderId);
 if(!states.includes(expectedState)||!states.includes(state))throw new BusinessError(400,'Estado inválido.');
 reason=text(reason,500);
 if(state==='cancelled'&&confirm!=='yes')throw new BusinessError(400,'Confirma la cancelación y liberación de todas las reservas del pedido.');
 try{return await db.transaction(async c=>{
  await lockIdentity(c);
  const order=await lock(c,orderId,user.id);
  if(!order)throw new BusinessError(404,'Pedido inexistente.');
  if(order.operational_state!==expectedState)throw new BusinessError(409,'El estado cambió. Recarga el pedido.');
  if(state===expectedState)return {state,repeated:true};
  if(expectedState==='cancelled')throw new BusinessError(409,'El pedido cancelado conserva su historial.');
  if(state==='cancelled'){
   // Preparación es una fase bloqueada; retornar a pendiente dentro de la misma transacción.
   if(expectedState==='ready')await writeState(c,user,orderId,'preparing','Retorno a preparación para cancelar: '+reason.slice(0,450));
   if(['preparing','ready'].includes(expectedState))await writeState(c,user,orderId,'pending','Retorno a pendiente para cancelar: '+reason.slice(0,460));
   const holds=await rows('SELECT r.inventory_id AS id,i.stock_revision AS revision FROM order_stock_reservations r JOIN inventory i ON i.id=r.inventory_id WHERE r.order_id=$1 ORDER BY r.inventory_id LIMIT 501',[orderId],c);
   if(holds.length>500)throw new BusinessError(409,'Pedido excede el límite de cancelación; requiere revisión.');
   await movements.context(c,{actor:user.id,reason:'Cancelación de pedido '+orderId});
   await c.query('DELETE FROM order_item_allocations WHERE order_id=$1',[orderId]);
   // La revisión leída es comprobada por el servicio existente; conflicto revierte toda cancelación.
   for(const h of holds)await setHeldInTransaction(c,{orderId,stockId:h.id,userId:user.id,desired:0,expected:h.revision});
  }
  await writeState(c,user,orderId,state,reason);
  return {state,repeated:false};
 });}catch(e){if(['23514','23503'].includes(e.code))throw new BusinessError(409,'Transición no permitida: revisa cobertura, reservas y estado.');throw e;}
}
module.exports={transition};
