const {inventory,images}=require('../repositories');
const {valuation}=require('../repositories/valuation');
const {plan,tables}=require('../services/planning');
const {xlsx,csv}=require('../utils/report-export');
const {planningHref}=require('../validators/planning');
const {linkedQuantity}=require('../repositories/order-reservations');
const business=require('../services/sales');
const variants=require('../repositories/variants');
const {code,text}=require('../validators/business');
const {decimal,money}=require('../validators/money');
const {missing,success}=require('../utils/http');

const classifications=require('../repositories/classifications');
const {inventoryQuery,inventoryHref}=require('../validators/inventory-query');
const list=async(req,res)=>{
 const filters=inventoryQuery(req.query),[result,options]=await Promise.all([inventory.page(filters),classifications.all()]);
 filters.page=result.page;
 res.render('inventario',{inventario:result.records,images:result.images,money,filters,pagination:result,metrics:result.metrics,...options,inventoryHref});
};

const createPage=async(req,res)=>{const product=typeof req.query.producto==='string'?req.query.producto:'';res.render('agregarinventario',{images:await images.all('active'),variantOptions:await variants.stockOptions(),selectedProduct:product});};

const create=async(req,res)=>{
 try{await business.createInventory({userId:req.user.id,codigo:code(req.body.codigo),descripcion:text(req.body.description,500),cantidad:business.quantity(req.body.cantidad,true),requireCatalog:true,variantId:req.body.variantId||null,stockMode:req.body.stockMode||'new',minStock:req.body.minStock,price:req.body.price,cost:req.body.cost});}
 catch(e){if(!(e instanceof business.BusinessError)&&!['23505','23503'].includes(e.code))throw e;const status=e instanceof business.BusinessError?e.status:409;const operationError=e instanceof business.BusinessError?e.message:e.code==='23505'?'Ya existe un registro de inventario con ese código o SKU.':'La referencia seleccionada ya no está disponible.';return res.status(status).render('agregarinventario',{images:await images.all('active'),variantOptions:await variants.stockOptions(),operationError});}
 success(req,res,'/inventario','Producto guardado');
};

const editPage=async(req,res)=>{
 const inventario=await inventory.byId(req.params.id);if(!inventario)return missing(res);res.render('editarinventario',{inventario,images:await images.all('active'),decimal,linkedQty:await linkedQuantity(inventario._id),reservationHistory:await inventory.reservationHistory(inventario._id)});
};

const edit=async(req,res)=>{
 let balance;
 try{balance=await business.editInventory({stockId:req.params.id,requireCatalog:true,code:code(req.body.codigo),description:text(req.body.description,500),amount:req.body.cantidad,revision:req.body.stockRevision,userId:req.user.id,minStock:req.body.minStock,price:req.body.price,cost:req.body.cost,reserved:req.body.reservedQty,reason:req.body.reason?text(req.body.reason,500):undefined});}
 catch(e){if(!(e instanceof business.BusinessError)&&!['23505','23503'].includes(e.code))throw e;const inventario=await inventory.byId(req.params.id);if(!inventario)return missing(res);const status=e instanceof business.BusinessError?e.status:409;const operationError=e instanceof business.BusinessError?e.message:e.code==='23505'?'Ya existe un registro con ese código.':'La referencia seleccionada ya no está disponible.';return res.status(status).render('editarinventario',{inventario,images:await images.all('active'),decimal,linkedQty:await linkedQuantity(inventario._id),reservationHistory:await inventory.reservationHistory(inventario._id),operationError});}
 success(req,res,'/inventario',balance.code+' · Editado correctamente. Reservadas: '+balance.reserved+'. Disponibles: '+balance.available+'.');
};

const remove=async(req,res)=>{
 await business.deleteInventory(req.params.id,req.user.id);success(req,res,'/inventario','Eliminado con éxito');
};

const valuationPage=async(req,res)=>res.render('valoracion',{balances:await valuation(),money});
const planningPage=async(req,res)=>{
 const report=await plan(req.user,req.query),format=report.filters.format,filename='wesports-abastecimiento-'+report.today;
 if(format==='xlsx'){res.attachment(filename+'.xlsx').type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(xlsx(tables(report)));return;}
 if(format==='csv'){res.attachment(filename+'.csv').type('text/csv; charset=utf-8').send(csv(tables(report).at(-1).rows));return;}
 res.render('planificacion',{report,planningHref});
};
module.exports={list,createPage,create,editPage,edit,remove,valuationPage,planningPage};
