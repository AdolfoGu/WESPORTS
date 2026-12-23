const {pageError}=require('./page-error');
const missing=res=>pageError(res,404);
const success=(req,res,url,message)=>{req.flash('successMessage',message);res.redirect(url);};
const warning=(req,res,url,message)=>{req.flash('signupMessage',message);res.redirect(url);};
module.exports={missing,success,warning};
