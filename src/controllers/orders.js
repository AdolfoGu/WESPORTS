const {orders,items}=require('../repositories');
const {orderData}=require('../validators/business');
const {missing,success}=require('../utils/http');
const workspace=require('./order-workspace');
const {BusinessError}=require('../errors/business-error');
const {can}=require('../permissions');
const unified=id=>'/pedidos/'+id+'/gestion';

const {historyPage}=require('../repositories/history');
const list=async(req,res)=>{
 const history=await historyPage('orders',req.user.id,req.query);
 res.render('dashboard',{history,products:history.rows});
};

const create=async(req,res)=>{
 const order=await orders.create({...orderData(req.body),Usuario:req.user.id});success(req,res,'/dashboard?creado='+encodeURIComponent(order.id),'Agregado correctamente · Pedido '+order.Pedido);
};

const editPage=async(req,res)=>{
 const product=await orders.byOwner(req.params.id,req.user.id);if(!product)return missing(res);if(['preparing','ready','cancelled'].includes((await orders.stateByOwner(req.params.id,req.user.id))?.state))throw new BusinessError(409,'El estado no permite editar el pedido.');res.render('edit',{product});
};

const edit=async(req,res)=>{
 if(!await orders.edit(req.params.id,req.user.id,orderData(req.body)))return missing(res);
 success(req,res,unified(req.params.id),'Editado correctamente');
};

const remove=async(req,res)=>{
 if((await orders.remove(req.params.id,req.user.id)).rowCount!==1)return missing(res);
 success(req,res,'/dashboard','Eliminado correctamente');
};

const detailEditPage=workspace.page;
const detailPage=async(req,res)=>{
 if(can(req.user,'orders:write'))return workspace.page(req,res);
 const product=await orders.byOwner(req.params.id,req.user.id);if(!product)return missing(res);
 res.render('verbitacora',{products:[product],tshirt:await items.all(req.params.id,req.user.id)});
};
// Los enlaces antiguos conservan consulta/propiedad; los POST de doble captura
// ya no escriben. No transformar un formulario histórico en una reserva implícita.
const obsoleteOrderWrite=async(req,res)=>{
 if(!await orders.byOwner(req.params.id,req.user.id))return missing(res);
 throw new BusinessError(409,'Este formulario fue sustituido. Abre Gestión del pedido para continuar.');
};
const editItemPage=async(req,res)=>{
 const item=await items.byOwner(req.params.id,req.user.id);if(!item)return missing(res);
 res.redirect(unified(item.bitacora)+'#order-lines');
};
const obsoleteItemWrite=async(req,res)=>{
 if(!await items.byOwner(req.params.id,req.user.id))return missing(res);
 throw new BusinessError(409,'Este formulario fue sustituido. Abre Gestión del pedido para continuar.');
};
module.exports={list,create,editPage,edit,remove,detailEditPage,detailPage,createItem:obsoleteOrderWrite,editItemPage,editItem:obsoleteItemWrite,removeItem:obsoleteItemWrite,reservationPage:workspace.page,reservationChange:obsoleteOrderWrite,workspacePage:workspace.page,workspaceAdd:workspace.add,workspaceReserve:workspace.reserve,workspaceState:workspace.state,workspaceEdit:workspace.edit,workspaceRemove:workspace.remove,workspaceReconcile:workspace.reconcile,workspaceRelease:workspace.release};
