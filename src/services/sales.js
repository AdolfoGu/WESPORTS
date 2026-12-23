const db=require('../database');
const tx=require('../repositories/stock-transactions');
const movements=require('../repositories/movements');
const {linkedQuantity}=require('../repositories/order-reservations');
const {inventory}=require('../repositories/inventory');
const {images}=require('../repositories/catalog');
const variants=require('../repositories/variants');
async function requireModel(c,code){const model=await images.lockCode(code,c);if(!model)throw new BusinessError(409,'El modelo no existe en el catálogo. Actualiza el formulario.');if(model.archivedAt)throw new BusinessError(409,'El producto está archivado. Reactívalo antes de registrar inventario.');}
const {cents}=require('../validators/money');
const MAX=Number.MAX_SAFE_INTEGER;
const {BusinessError}=require('../errors/business-error');
const {quantity,id}=require('../validators/quantity');
function existingResult(existing,userId,stockId,n){
 if(existing.Usuario!==userId||existing.inventoryId!==stockId||existing.CantidadV!==n)throw new BusinessError(409,'La solicitud de venta ya fue utilizada con otros datos.');
 return {sale:existing,repeated:true};
}
async function registerSale({stockId,userId,requestId,amount,revision}){
 id(stockId);id(userId);id(requestId);const n=quantity(amount),now=new Date(),date=[now.getDate(),now.getMonth()+1,now.getFullYear()].join('/');
 return db.transaction(async c=>{
  // Una clave de solicitud se serializa incluso cuando todavía no existe la fila.
  await tx.lockRequest(c,requestId);
  const previous=await tx.previous(c,requestId);
  if(previous)return existingResult(previous,userId,stockId,n);
  // Bloquear primero el producto, después el stock, igual que la transferencia.
  const identity=await tx.stockIdentity(c,stockId);if(!identity)throw new BusinessError(404,'Inventario inexistente.');
  const model=await images.lockForSale(identity.codigo,identity.variant_id,c);
  const stock=await tx.lockStock(c,stockId);
  if(!stock)throw new BusinessError(404,'Inventario inexistente.');
  if(stock.codigo!==identity.codigo||stock.variant_id!==identity.variant_id)throw new BusinessError(409,'El inventario cambió. Recarga el formulario.');
  if(model?.archivedAt)throw new BusinessError(409,'El producto está archivado. Reactívalo antes de vender.');
  if(stock.cantidad-stock.reserved_qty<n||stock.stock_revision>=MAX)throw new BusinessError(409,'No hay suficientes existencias disponibles (sin reservas) o requiere revisión.');
  if((stock.price_cents!==null||revision!==undefined)&&quantity(revision,true)!==stock.stock_revision)throw new BusinessError(409,'El inventario o precio cambió. Recarga el formulario.');
  await movements.context(c,{actor:userId,kind:'sale',saleId:requestId,reason:'Venta confirmada'});
  await tx.subtract(c,stockId,n);
  const sale=await tx.insertSale(c,requestId,n,stock.codigo,date,userId,stockId,now,stock.price_cents,stock.cost_cents,stock.product_code,stock.variant_size,stock.variant_color);
  return {sale,repeated:false};
 });
}
async function cancelSale({saleId,userId}){
 id(saleId);id(userId);
 return db.transaction(async c=>{
  const sale=await tx.lockSale(c,saleId,userId);
  if(!sale)throw new BusinessError(404,'Venta inexistente.');
  if(await tx.paidReceipt(c,saleId))throw new BusinessError(409,'Venta POS pagada: requiere devolución integral.');
  if(sale.status==='cancelled')return {sale,repeated:true};
  if(sale.status!=='confirmed'||!sale.inventoryId)throw new BusinessError(409,'Venta histórica: requiere conciliación manual.');
  const stock=await tx.lockReturnStock(c,sale.inventoryId);
  if(!stock||stock.cantidad>MAX-sale.CantidadV||stock.stock_revision>=MAX)throw new BusinessError(409,'No se puede restituir inventario.');
  await movements.context(c,{actor:userId,kind:'cancel',saleId,reason:'Cancelación de venta'});
  await tx.restore(c,sale.inventoryId,sale.CantidadV);
  const cancelled=await tx.markCancelled(c,saleId,userId);
  return {sale:cancelled,repeated:false};
 });
}
async function editInventory({stockId,code,description,amount,revision,userId,minStock,price,cost,reason,reserved,requireCatalog=false}){
 id(stockId);const n=quantity(amount,true),v=quantity(revision,true);
 return db.transaction(async c=>{
  const identity=await tx.stockIdentity(c,stockId);if(!identity)throw new BusinessError(404,'Inventario inexistente.');
  if(requireCatalog&&identity.codigo!==code)await requireModel(c,code);
  const model=reserved!==undefined?await images.lockForSale(identity.codigo,identity.variant_id,c):null;
  const stock=await tx.lockEditStock(c,stockId);
  if(!stock)throw new BusinessError(404,'Inventario inexistente.');
  if(stock.stock_revision!==v||v>=MAX)throw new BusinessError(409,'Inventario modificado. Recarga el formulario.');
  if(stock.variant_id&&stock.codigo!==code)throw new BusinessError(409,'El SKU del inventario vinculado no puede cambiarse.');
  if(stock.codigo!==code&&await tx.linked(c,stockId))throw new BusinessError(409,'El código tiene historial de ventas y no se puede cambiar.');
  if(stock.codigo!==identity.codigo||stock.variant_id!==identity.variant_id)throw new BusinessError(409,'Inventario modificado. Recarga el formulario.');
  const reserve=reserved===undefined?stock.reserved_qty:quantity(reserved,true);
  if(reserve<await linkedQuantity(stockId,c))throw new BusinessError(409,'El total reservado no puede ser menor a las unidades comprometidas en pedidos. Libéralas desde el pedido.');
  if(reserve>n)throw new BusinessError(409,'La cantidad física no puede ser menor que las reservas.');
  if((stock.reserved_qty>0||reserve>0)&&stock.codigo!==code)throw new BusinessError(409,'Libera las reservas antes de cambiar el código.');
  if(reserve>stock.reserved_qty&&(!model||model.archivedAt))throw new BusinessError(409,'Solo se pueden aumentar reservas de productos activos vinculados.');
  if(reserve!==stock.reserved_qty&&(!userId||typeof reason!=='string'||!reason.trim()))throw new BusinessError(400,'Indica un motivo para el cambio de reservas.');
  await movements.context(c,{actor:userId,reason:reason||'Ajuste manual'});
  await tx.updateStock(c,stockId,code,description,n,minStock===undefined?stock.min_stock:quantity(minStock,true),price===undefined?stock.price_cents:cents(price),cost===undefined?stock.cost_cents:cents(cost),reserve);
  return {code,reserved:reserve,available:n-reserve};
 });
}
async function createInventory({userId,codigo,descripcion,cantidad,minStock,price,cost,requireCatalog=false,variantId=null,stockMode='new'}){
 return db.transaction(async c=>{
  let priceCents=cents(price),costCents=cents(cost);
  if(variantId){
   id(variantId);if(!['new','transfer'].includes(stockMode))throw new BusinessError(400,'Selecciona el origen de existencias.');
   if(!Number.isSafeInteger(cantidad)||cantidad<0)throw new BusinessError(400,'Cantidad inválida.');
   const product=await images.lockProduct(codigo,c);if(!product)throw new BusinessError(409,'Modelo inexistente.');if(product.archivedAt)throw new BusinessError(409,'El producto está archivado. Reactívalo antes de registrar inventario.');
   const variant=await variants.lockForStock(product.id,variantId,c);if(!variant)throw new BusinessError(409,'La variante no pertenece al modelo seleccionado.');
   const legacy=await tx.lockUnassigned(c,codigo);
   if(stockMode==='transfer'){
    if(!legacy||cantidad<1||legacy.cantidad-legacy.reserved_qty<cantidad||legacy.stock_revision>=MAX)throw new BusinessError(409,'Saldo sin asignar insuficiente para transferir.');
    if(costCents!==null&&costCents!==legacy.cost_cents)throw new BusinessError(409,'El costo de las unidades transferidas debe conservarse; déjalo vacío para heredarlo.');
    costCents=legacy.cost_cents;if(priceCents===null)priceCents=legacy.price_cents;
    await movements.context(c,{actor:userId,reason:'Transferencia a variante '+variant.sku});await tx.subtract(c,legacy.id,cantidad);
   }else if(legacy&&legacy.cantidad>0&&cantidad>0)throw new BusinessError(409,'Hay existencias sin asignar. Usa Transferir desde modelo para evitar duplicarlas. Si son unidades nuevas, registra un ajuste después de crear la variante con cero.');
   codigo=variant.sku;
  }else{if(stockMode==='transfer')throw new BusinessError(400,'Selecciona una variante para transferir.');if(requireCatalog)await requireModel(c,codigo);else{const model=await images.lockCode(codigo,c);if(model?.archivedAt)throw new BusinessError(409,'El producto está archivado.');}}
  await movements.context(c,{actor:userId,reason:stockMode==='transfer'?'Recepción desde saldo sin asignar':'Alta de inventario'});
  return inventory.create({codigo,descripcion,cantidad,minStock:minStock===undefined?5:quantity(minStock,true),priceCents,costCents,variantId},c);
 });
}
async function deleteInventory(stockId,userId){
 id(stockId);
 try{await db.transaction(async c=>{const stock=await tx.lockEditStock(c,stockId);if(stock?.reserved_qty>0)throw new BusinessError(409,'Libera las reservas antes de eliminar el inventario.');await movements.context(c,{actor:userId,reason:'Baja de inventario'});const result=await tx.deleteStock(stockId,c);if(result.rowCount!==1)throw new BusinessError(404,'Inventario inexistente.');});}
 catch(e){if(e.code==='23503')throw new BusinessError(409,'Inventario vinculado al historial de ventas.');throw e;}
}
module.exports={BusinessError,quantity,registerSale,cancelSale,editInventory,deleteInventory,createInventory};
