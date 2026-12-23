const {pageError}=require('../utils/page-error');
const crypto=require('crypto');
const {loginError}=require('../utils/login-error');
const {validId}=require('../validators/identity');
const {asyncRoute}=require('../utils/async-route');
const sameUser=(req,res,next)=>validId(req.params.id)&&req.user&&String(req.user.id)===req.params.id?next():pageError(res,404);
const own=Model=>asyncRoute(async(req,res,next)=>{
 if(!req.user||!validId(req.params.id)||!await Model.exists({_id:req.params.id,Usuario:req.user.id}))return pageError(res,404);
 next();
});
const csrfToken=(req,res,next)=>{if(!req.session.csrfToken)req.session.csrfToken=crypto.randomBytes(32).toString('hex');res.locals.csrfToken=req.session.csrfToken;next();};
const csrf=(req,res,next)=>{
 if(['GET','HEAD','OPTIONS'].includes(req.method))return next();
 const supplied=req.body&&req.body._csrf,expected=req.session&&req.session.csrfToken;
 if(typeof supplied!=='string'||typeof expected!=='string'||!/^[0-9a-f]{64}$/.test(supplied)||!/^[0-9a-f]{64}$/.test(expected)||!crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)))return loginError(req,res,403,'csrf');
 next();
};
const originGuard=(req,res,next)=>{
 if(['GET','HEAD','OPTIONS'].includes(req.method))return next();
 const origin=req.get('Origin'),allowed=process.env.APP_ORIGIN||'http://localhost:3000';
 // Exact loopback aliases for the local Compose configuration only.
 const local=['http://localhost:3000','http://127.0.0.1:3000'];
 const accepted=origin===allowed||(local.includes(allowed)&&local.includes(origin));
 if((origin&&!accepted)||req.get('Sec-Fetch-Site')==='cross-site')return loginError(req,res,403,'origin');
 next();
};
module.exports={sameUser,own,csrfToken,csrf,originGuard};
