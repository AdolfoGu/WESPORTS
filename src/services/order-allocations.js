const db=require('../database');
const {row}=require('../repositories/common');
const reservations=require('../repositories/order-reservations');
const {lockIdentity}=require('../repositories/product-identity');
const {quantity,id}=require('../validators/quantity');
const {can}=require('../permissions');
const {BusinessError}=require('../errors/business-error');
const movements=require('../repositories/movements');
const {setHeldInTransaction}=require('./order-reservations');
// Conciliación explícita: sólo asigna parte de una reserva existente, nunca aparta stock adicional.
// Serializar identidad comercial antes de bloquear el pedido, igual que catálogo y cancelación.
async function allocateExisting(user,{orderId,itemId,stockId,amount,expectedAmount,expectedHeld}){
 if(!can(user,'orders:write'))throw new BusinessError(403,'Sin permiso para vincular reservas a productos.');
 id(user.id);id(orderId);id(itemId);id(stockId);
 const desired=quantity(amount,true),expected=quantity(expectedAmount,true),heldExpected=quantity(expectedHeld,true);
 return db.transaction(async c=>{
  await lockIdentity(c);
   if(!await reservations.lockOrder(c,orderId,user.id))throw new BusinessError(404,'Pedido inexistente.');
  const item=await row('SELECT id FROM order_items WHERE id=$1 AND order_id=$2 AND user_id=$3 FOR UPDATE',[itemId,orderId,user.id],c);
  if(!item)throw new BusinessError(404,'Partida inexistente.');
  const held=await row('SELECT qty FROM order_stock_reservations WHERE order_id=$1 AND inventory_id=$2 FOR UPDATE',[orderId,stockId],c);
  if(!held||held.qty!==heldExpected)throw new BusinessError(409,'La reserva cambió. Recarga el pedido.');
  const prior=(await row('SELECT qty FROM order_item_allocations WHERE item_id=$1 AND inventory_id=$2',[itemId,stockId],c))?.qty??0;
  if(prior!==expected)throw new BusinessError(409,'La asignación cambió. Recarga el pedido.');
  if(prior===desired)return {assigned:prior,held:held.qty};
  await movements.context(c,{actor:user.id,reason:'Conciliación de partida '+itemId});
  try{
   if(!desired)await c.query('DELETE FROM order_item_allocations WHERE item_id=$1 AND inventory_id=$2',[itemId,stockId]);
   else if(prior)await c.query('UPDATE order_item_allocations SET qty=$3 WHERE item_id=$1 AND inventory_id=$2',[itemId,stockId,desired]);
   else await c.query('INSERT INTO order_item_allocations(item_id,order_id,inventory_id,qty) VALUES($1,$2,$3,$4)',[itemId,orderId,stockId,desired]);
  }catch(e){if(e.code==='23514'||e.code==='23503')throw new BusinessError(409,'La asignación no corresponde al SKU/talla o excede la partida o reserva.');throw e;}
  return {assigned:desired,held:held.qty};
 });
}
// Reserva nueva por partida: preserva el apartado histórico no asignado, y modifica
// exactamente el delta de esta partida en el agregado de RC4. No registra ventas.
async function reserveItem(user,{orderId,itemId,stockId,amount,expectedAmount,expectedHeld,revision}){
 if(!can(user,'orders:write'))throw new BusinessError(403,'Sin permiso para reservar pedidos.');
 id(user.id);id(orderId);id(itemId);id(stockId);
 const desired=quantity(amount,true),expected=quantity(expectedAmount,true),heldExpected=quantity(expectedHeld,true),stockExpected=quantity(revision,true);
 try{
  return await db.transaction(async c=>{
   await lockIdentity(c);
   if(!await reservations.lockOrder(c,orderId,user.id))throw new BusinessError(404,'Pedido inexistente.');
   const item=await row('SELECT cantidad,modelo,talla FROM order_items WHERE id=$1 AND order_id=$2 AND user_id=$3 FOR UPDATE',[itemId,orderId,user.id],c);
   if(!item)throw new BusinessError(404,'Partida inexistente.');
   const held=(await reservations.current(c,orderId,stockId))?.qty??0;
   const prior=(await row('SELECT qty FROM order_item_allocations WHERE item_id=$1 AND inventory_id=$2',[itemId,stockId],c))?.qty??0;
   if(held!==heldExpected||prior!==expected)throw new BusinessError(409,'La reserva o asignación cambió. Recarga el pedido.');
   const other=(await row('SELECT coalesce(sum(qty),0)::text AS n FROM order_item_allocations WHERE item_id=$1 AND inventory_id<>$2',[itemId,stockId],c)).n;
   if(BigInt(desired)+BigInt(other)>BigInt(item.cantidad))throw new BusinessError(409,'La reserva excede la cantidad solicitada.');
   const delta=desired-prior,next=BigInt(held)+BigInt(delta);
   if(next<0n||next>BigInt(Number.MAX_SAFE_INTEGER))throw new BusinessError(409,'Cantidad reservada fuera de rango.');
   const assign=async()=>{
    await movements.context(c,{actor:user.id,reason:'Reserva de partida '+itemId});
    if(!desired)await c.query('DELETE FROM order_item_allocations WHERE item_id=$1 AND inventory_id=$2',[itemId,stockId]);
    else if(prior)await c.query('UPDATE order_item_allocations SET qty=$3 WHERE item_id=$1 AND inventory_id=$2',[itemId,stockId,desired]);
    else await c.query('INSERT INTO order_item_allocations(item_id,order_id,inventory_id,qty) VALUES($1,$2,$3,$4)',[itemId,orderId,stockId,desired]);
   };
   // Al reducir, quitar primero la asignación para respetar el piso del agregado.
   // Al aumentar, crear primero el saldo padre para respetar FK. Si alguna falla, rollback total.
   if(delta<0)await assign();
   const balance=await setHeldInTransaction(c,{orderId,stockId,userId:user.id,desired:Number(next),expected:stockExpected});
   if(delta>0)await assign();
   return {...balance,assigned:desired,changed:delta!==0,requested:item.cantidad};
  });
 }catch(e){if(['23514','23503'].includes(e.code))throw new BusinessError(409,'La partida no corresponde al SKU/talla o excede la reserva.');throw e;}
}
module.exports={allocateExisting,reserveItem};
