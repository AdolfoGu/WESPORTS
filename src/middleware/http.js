const {pageError}=require('../utils/page-error');
const {validId,asyncRoute}=require('../security');
const {BusinessError}=require('../errors/business-error');
const auth=(req,res,next)=>req.isAuthenticated()?next():res.redirect('/');
const route=fn=>asyncRoute(async(req,res,next)=>{
 if(req.params.id&&!validId(req.params.id))return pageError(res,404);
 try{await fn(req,res,next);}catch(e){
  if(e instanceof BusinessError)return pageError(res,e.status,e.message);
  if(e.code==='23505')return pageError(res,409,'Ya existe un registro con esa clave.');
  if(e.code==='23503')return pageError(res,409,'El registro tiene referencias o ya no existe.');
  if(['40P01','40001','55P03'].includes(e.code))return pageError(res,409,'Otra operación modificó o bloqueó los registros. Recarga la página e inténtalo nuevamente.');
  if(e.code==='23514')return pageError(res,409,'La operación es incompatible con el estado, las referencias o las cantidades registradas.');
  throw e;
 }
});
module.exports={auth,route};
