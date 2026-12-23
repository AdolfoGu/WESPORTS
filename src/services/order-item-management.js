const db=require('../database');
const {row,rows}=require('../repositories/common');
const {lockIdentity}=require('../repositories/product-identity');
const {setHeldInTransaction}=require('./order-reservations');
const reservations=require('../repositories/order-reservations');
const {can}=require('../permissions');
const {id,quantity}=require('../validators/quantity');
const {text}=require('../validators/business');
const {BusinessError}=require('../errors/business-error');
const movements=require('../repositories/movements');
function authorize(user,orderId){if(!can(user,'orders:write'))throw new BusinessError(403,'Sin permiso para administrar pedidos.');id(user.id);id(orderId);}
async function lockMutable(c,user,orderId){
 const order=await row('SELECT operational_state FROM orders WHERE id=$1 AND user_id=$2 FOR UPDATE',[orderId,user.id],c);
 if(!order)throw new BusinessError(404,'Pedido inexistente.');
 if(!['draft','pending'].includes(order.operational_state))throw new BusinessError(409,'Regresa el pedido a pendiente antes de editar.');
 return order;
}
// Editar cantidad o eliminar conserva los apartados sin asignar. No sustituye SKU.
async function changeItem(user,{orderId,itemId,amount,description,expectedRequested,expectedAssigned,remove=false,confirmRelease}){
 authorize(user,orderId);id(itemId);
 const next=remove?0:quantity(amount),priorRequested=quantity(expectedRequested),priorAssigned=quantity(expectedAssigned,true);
 if(!remove)description=text(description,500);
 try{return await db.transaction(async c=>{
  await lockIdentity(c);await lockMutable(c,user,orderId);
  const item=await row('SELECT cantidad FROM order_items WHERE id=$1 AND order_id=$2 AND user_id=$3 FOR UPDATE',[itemId,orderId,user.id],c);
  if(!item)throw new BusinessError(404,'Partida inexistente.');
  const allocations=await rows('SELECT a.inventory_id AS id,a.qty,r.qty AS held,i.stock_revision AS revision FROM order_item_allocations a JOIN order_stock_reservations r ON r.order_id=a.order_id AND r.inventory_id=a.inventory_id JOIN inventory i ON i.id=a.inventory_id WHERE a.item_id=$1 ORDER BY a.inventory_id',[itemId],c);
  const total=allocations.reduce((s,a)=>s+BigInt(a.qty),0n);
  if(item.cantidad!==priorRequested||total!==BigInt(priorAssigned))throw new BusinessError(409,'La partida cambió. Recarga el pedido.');
  let excess=total>BigInt(next)?total-BigInt(next):0n;
  if(excess>0n&&confirmRelease!=='yes')throw new BusinessError(409,'Confirma la liberación de unidades asignadas.');
  // Una partida moderna debe tener un único registro de stock. Si hay varias, no
  // escoger arbitrariamente qué variante liberar al reducir; eliminar sí libera todas.
  if(excess>0n&&!remove&&allocations.length>1)throw new BusinessError(409,'Resuelve las asignaciones múltiples antes de reducir.');
  for(const a of allocations){
   if(excess===0n)break;
   const delta=Number(excess<BigInt(a.qty)?excess:BigInt(a.qty)),remaining=a.qty-delta;
   await movements.context(c,{actor:user.id,reason:'Ajuste de partida '+itemId});
   if(remaining===0)await c.query('DELETE FROM order_item_allocations WHERE item_id=$1 AND inventory_id=$2',[itemId,a.id]);
   else await c.query('UPDATE order_item_allocations SET qty=$3 WHERE item_id=$1 AND inventory_id=$2',[itemId,a.id,remaining]);
   await setHeldInTransaction(c,{orderId,stockId:a.id,userId:user.id,desired:a.held-delta,expected:a.revision});
   excess-=BigInt(delta);
  }
  if(remove)await c.query('DELETE FROM order_items WHERE id=$1',[itemId]);
  else await c.query('UPDATE order_items SET cantidad=$2,descripcion=$3 WHERE id=$1',[itemId,next,description]);
  return {removed:remove,requested:next,assigned:String(total>BigInt(next)?BigInt(next):total)};
 });}catch(e){if(['23514','23503'].includes(e.code))throw new BusinessError(409,'No se pudo modificar la partida sin afectar sus reservas.');throw e;}
}
// Liberación histórica: sólo reduce el saldo que aún no pertenece a ninguna partida.
async function releaseUnassigned(user,{orderId,stockId,amount,expectedHeld,expectedUnassigned,revision}){
 authorize(user,orderId);id(stockId);
 const release=quantity(amount),heldExpected=quantity(expectedHeld),unassignedExpected=quantity(expectedUnassigned,true),stockExpected=quantity(revision,true);
 return db.transaction(async c=>{
  await lockIdentity(c);await lockMutable(c,user,orderId);
  const held=(await reservations.current(c,orderId,stockId))?.qty??0;
  const allocated=BigInt((await row('SELECT coalesce(sum(qty),0)::text AS n FROM order_item_allocations WHERE order_id=$1 AND inventory_id=$2',[orderId,stockId],c)).n);
  const unassigned=BigInt(held)-allocated;
  if(held!==heldExpected||unassigned!==BigInt(unassignedExpected)||BigInt(release)>unassigned)throw new BusinessError(409,'La reserva sin asignar cambió o es insuficiente.');
  return setHeldInTransaction(c,{orderId,stockId,userId:user.id,desired:held-release,expected:stockExpected});
 });
}
module.exports={changeItem,releaseUnassigned};
