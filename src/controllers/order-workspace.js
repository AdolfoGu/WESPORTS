// Controlador del espacio unificado de pedidos.
const {workspace}=require('../services/order-workspace');
const catalog=require('../services/order-catalog');
const {reserveItem,allocateExisting}=require('../services/order-allocations');
const {transition}=require('../services/order-lifecycle');
const {changeItem,releaseUnassigned}=require('../services/order-item-management');
const {quantity}=require('../validators/quantity');
const {BusinessError}=require('../errors/business-error');
const {success,warning}=require('../utils/http');
const href=id=>'/pedidos/'+id+'/gestion';
async function page(req,res){
 const report=await workspace(req.user,req.params.id);
 const q=req.query.q===undefined?'':req.query.q;
 const options=await catalog.search(req.user,req.params.id,q);
 res.render('order-workspace',{report,q,options});
}
async function add(req,res){
 await catalog.add(req.user,{orderId:req.params.id,productId:req.body.productId,variantId:req.body.variantId,amount:req.body.amount,description:req.body.description});
 success(req,res,href(req.params.id)+'#order-lines','Partida agregada correctamente.');
}
async function reserve(req,res){
 const result=await reserveItem(req.user,{orderId:req.params.id,itemId:req.params.itemId,stockId:req.body.stockId,amount:req.body.amount,expectedAmount:req.body.expectedAmount,expectedHeld:req.body.expectedHeld,revision:req.body.revision});
 const url=href(req.params.id)+'#order-lines';
 if(!result.changed)return warning(req,res,url,result.assigned===0?'Reserva sin cambios: ninguna unidad quedó reservada. Si hay disponibilidad, indica una cantidad mayor a cero.':'Reserva sin cambios: ya hay '+result.assigned+' de '+result.requested+' unidades reservadas.');
 success(req,res,url,result.assigned===0?'Reserva liberada: 0 de '+result.requested+' unidades reservadas.':'Reserva de partida actualizada: '+result.assigned+' de '+result.requested+' unidades reservadas.');
}
async function state(req,res){
 await transition(req.user,{orderId:req.params.id,expectedState:req.body.expectedState,state:req.body.state,reason:req.body.reason,confirm:req.body.confirm});
 success(req,res,href(req.params.id),'Estado del pedido actualizado.');
}
async function edit(req,res){
 await changeItem(req.user,{orderId:req.params.id,itemId:req.params.itemId,amount:req.body.amount,description:req.body.description,expectedRequested:req.body.expectedRequested,expectedAssigned:req.body.expectedAssigned,confirmRelease:req.body.confirmRelease});
 success(req,res,href(req.params.id)+'#order-lines','Partida actualizada.');
}
async function remove(req,res){
 await changeItem(req.user,{orderId:req.params.id,itemId:req.params.itemId,expectedRequested:req.body.expectedRequested,expectedAssigned:req.body.expectedAssigned,remove:true,confirmRelease:req.body.confirmRelease});
 success(req,res,href(req.params.id)+'#order-lines','Partida eliminada.');
}
async function reconcile(req,res){
 const prior=quantity(req.body.expectedAmount,true),extra=quantity(req.body.amount);
 if(!Number.isSafeInteger(prior+extra))throw new BusinessError(400,'Cantidad inválida.');
 await allocateExisting(req.user,{orderId:req.params.id,itemId:req.body.itemId,stockId:req.body.stockId,amount:String(prior+extra),expectedAmount:String(prior),expectedHeld:req.body.expectedHeld});
 success(req,res,href(req.params.id)+'#historical-holds','Reserva vinculada al producto; inventario sin cambios.');
}
async function release(req,res){
 await releaseUnassigned(req.user,{orderId:req.params.id,stockId:req.body.stockId,amount:req.body.amount,expectedHeld:req.body.expectedHeld,expectedUnassigned:req.body.expectedUnassigned,revision:req.body.revision});
 success(req,res,href(req.params.id),'Reserva sin asignar liberada.');
}
module.exports={page,add,reserve,state,edit,remove,reconcile,release};
