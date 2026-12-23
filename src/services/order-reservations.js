const db=require('../database');
const reservations=require('../repositories/order-reservations');
const {lockIdentity}=require('../repositories/product-identity');
const tx=require('../repositories/stock-transactions');
const {images}=require('../repositories/catalog');
const movements=require('../repositories/movements');
const {BusinessError}=require('../errors/business-error');
const {quantity,id}=require('../validators/quantity');
// Las rutas exigen orders:write; el servicio valida propiedad y revisión.
async function setOrderReservation({orderId,stockId,userId,amount,revision}){
 id(orderId);id(stockId);id(userId);
 const desired=quantity(amount,true),expected=quantity(revision,true);
 return db.transaction(async c=>{await lockIdentity(c);return setHeldInTransaction(c,{orderId,stockId,userId,desired,expected});});
}
// Internal helper: callers must acquire lockIdentity BEFORE locking any order or stock,
// and use the same transaction. It rechecks ownership and locks.
async function setHeldInTransaction(c,{orderId,stockId,userId,desired,expected}){
  const order=await reservations.lockOrder(c,orderId,userId);
  if(!order)throw new BusinessError(404,'Pedido inexistente.');
  const identity=await tx.stockIdentity(c,stockId);
  if(!identity)throw new BusinessError(404,'Inventario inexistente.');
  // Mismo orden de bloqueo producto -> inventario que las ventas.
  const model=await images.lockForSale(identity.codigo,identity.variant_id,c);
  const stock=await tx.lockEditStock(c,stockId);
  if(!stock)throw new BusinessError(404,'Inventario inexistente.');
  if(stock.codigo!==identity.codigo||stock.variant_id!==identity.variant_id||stock.stock_revision!==expected)
   throw new BusinessError(409,'El inventario cambió. Recarga el formulario.');
  const prior=(await reservations.current(c,orderId,stockId))?.qty??0;
  const delta=desired-prior;
  if(!delta)return {linked:prior,reserved:stock.reserved_qty,available:stock.cantidad-stock.reserved_qty,revision:expected};
  if(delta>0&&(!model||model.archivedAt))throw new BusinessError(409,'Solo se pueden reservar productos activos vinculados.');
  if(delta>stock.cantidad-stock.reserved_qty||stock.stock_revision>=Number.MAX_SAFE_INTEGER)
   throw new BusinessError(409,'Existencias disponibles o revisión insuficiente.');
  await movements.context(c,{actor:userId,reason:(delta>0?'Reserva pedido ':'Liberación pedido ')+orderId});
  if(!desired)await reservations.remove(c,orderId,stockId);
  else if(prior)await reservations.update(c,orderId,stockId,desired);
  else await reservations.create(c,orderId,stockId,desired);
  return {linked:desired,reserved:stock.reserved_qty+delta,available:stock.cantidad-stock.reserved_qty-delta,revision:expected+1};
}
module.exports={setOrderReservation,setHeldInTransaction};
