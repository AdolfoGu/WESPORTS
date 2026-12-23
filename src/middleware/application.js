const {pageError}=require('../utils/page-error');
const permissions=require('../permissions');
const security=require('../security');
const validateBody=(req,res,next)=>{if(req.body&&Object.values(req.body).some(v=>typeof v!=='string'))return pageError(res,400,'Campos inválidos.');next();};
const viewLocals=(req,res,next)=>{
 res.locals.appVersion=require('../../package.json').version;
 res.locals.signinMessage=req.flash('signinMessage');res.locals.signupMessage=req.flash('signupMessage');res.locals.successMessage=req.flash('successMessage');
 res.locals.user=req.user?{id:req.user.id,_id:req.user._id,name:req.user.name,puesto:req.user.puesto,email:req.user.email,role:permissions.roleOf(req.user)}:null;
 res.locals.can=permission=>permissions.can(req.user,permission);next();
};
const csrfUnlessMultipart=(req,res,next)=>req.method==='POST'&&(['/upimg','/catalogo/carga'].includes(req.path)||/^\/catalogo\/galeria\/[a-f0-9]{24}$/i.test(req.path))&&req.is('multipart/form-data')?next():security.csrf(req,res,next);
const authenticatedAsset=(req,res,next)=>req.isAuthenticated()?next():res.sendStatus(404);
const notFoundAsset=(req,res)=>res.sendStatus(404);
const errorHandler=(err,req,res,next)=>{console.error('Error de solicitud:',err.name);if(res.headersSent)return next(err);pageError(res,err.code==='LIMIT_FILE_SIZE'||err.status===413?413:err.status===400?400:500,'No fue posible completar la operación.');};
module.exports={validateBody,viewLocals,csrfUnlessMultipart,authenticatedAsset,notFoundAsset,errorHandler};
