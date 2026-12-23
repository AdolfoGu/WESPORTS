const {newId,inventory}=require('../repositories');
const business=require('../services/sales');
const {money}=require('../validators/money');
const {missing,success}=require('../utils/http');
const {images}=require('../repositories');

const createPage=async(req,res)=>{
 const inventario=await inventory.byId(req.params.id);if(!inventario)return missing(res);const model=await images.byTitle(inventario.productCode||inventario.codigo);if(model?.archivedAt){req.flash('signupMessage','El producto está archivado. Reactívalo antes de vender.');return res.redirect('/inventario');}if(inventario.availableQty===0){req.flash('signupMessage','No hay existencias disponibles para vender.');return res.redirect('/inventario');}res.render('venta',{inventario,requestId:newId(),money});
};

const register=async(req,res)=>{
 const result=await business.registerSale({stockId:req.params.id,userId:req.user.id,requestId:req.body.requestId,amount:req.body.cantidadv,revision:req.body.stockRevision});
 success(req,res,'/inventario',result.repeated?'La solicitud ya fue procesada; no se descontó inventario nuevamente.':'Venta efectuada con éxito');
};

const {historyPage}=require('../repositories/history');
const list=async(req,res)=>{
 const history=await historyPage('sales',req.user.id,req.query);
 res.render('verventas',{history,verventas:history.rows,money});
};

const cancel=async(req,res)=>{
 const result=await business.cancelSale({saleId:req.params.id,userId:req.user.id});
 success(req,res,'/verventas',result.repeated?'Venta ya cancelada; no se devolvió stock nuevamente.':'Venta cancelada e inventario restituido.');
};

module.exports={createPage,register,list,cancel};
