const {validText,validEmail,validPassword}=require('../security');
const {user}=require('../repositories');
const {missing,success,warning}=require('../utils/http');

const {pageError}=require('../utils/page-error');
const loginPage=(req,res)=>res.render('index',{signupOpen:process.env.ALLOW_SIGNUP==='true'});

const signupPage=(req,res)=>process.env.ALLOW_SIGNUP==='true'?res.render('signup'):pageError(res,403,'El registro está cerrado. Solicita acceso al administrador de WeSports.');

const signup=async(req,res)=>{
 if(process.env.ALLOW_SIGNUP!=='true')return pageError(res,403,'El registro está cerrado. Solicita acceso al administrador de WeSports.');
 const {name,puesto,email,password}=req.body;
 if(!validText(name,100)||!validText(puesto,100)||!validEmail(email)||!validPassword(password)){
  return warning(req,res,'/signup','Datos inválidos. Usa una contraseña de al menos 12 caracteres (máximo 72 bytes).');
 }
 const address=email.trim().toLowerCase();
 if(await user.byEmail(address))return warning(req,res,'/signup','No se pudo registrar la cuenta.');
 await user.create({name:name.trim(),puesto:puesto.trim(),email:address,password});
 res.redirect('/');
};

const profile=(req,res)=>res.render('profile');

const editPage=async(req,res)=>{
 const usuario=await user.byId(req.user.id);if(!usuario)return missing(res);res.render('editarusuario',{usuario});
};

const editProfile=async(req,res)=>{
 const {name,puesto,email,password,currentPassword}=req.body;
 const current=await user.authById(req.user.id);if(!current)return missing(res);
 if(!validText(name,100)||!validText(puesto,100)||!validEmail(email)||typeof currentPassword!=='string'||Buffer.byteLength(currentPassword)>72||!await user.verify(currentPassword,current.password_hash)||(password!==undefined&&password!==''&&!validPassword(password)))
  return warning(req,res,'/editusuario/'+req.user.id,'Datos inválidos o contraseña actual incorrecta.');
 const address=email.trim().toLowerCase(),duplicate=await user.byEmail(address);
 if(duplicate&&duplicate.id!==current.id)return warning(req,res,'/editusuario/'+current.id,'No se pudo actualizar el correo.');
 const updated=await user.edit(current.id,{name:name.trim(),puesto:puesto.trim(),email:address,password},current.password_hash);
 if(!updated)return res.status(409).send('La cuenta cambió. Vuelve a iniciar sesión.');
 if(password){
  await new Promise((resolve,reject)=>req.session.regenerate(err=>err?reject(err):resolve()));
  return success(req,res,'/','Contraseña actualizada. Inicia sesión con tu nueva contraseña.');
 }
 success(req,res,'/profile','Editado con éxito');
};

const deleteAccount=(req,res)=>res.status(409).send('La eliminación de cuentas está suspendida hasta implementar una baja segura que conserve el historial comercial.');

const logout=(req,res,next)=>req.session.destroy(err=>{if(err)return next(err);res.clearCookie('wesports.sid');res.redirect('/');});

module.exports={loginPage,signupPage,signup,profile,editPage,editProfile,deleteAccount,logout};
