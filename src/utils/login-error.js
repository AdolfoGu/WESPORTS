const messages={
 origin:['No se pudo iniciar sesión','El origen de la solicitud no está autorizado. Abre la página de acceso de WeSports y vuelve a intentarlo.'],
 csrf:['Sesión de acceso caducada','Actualiza la página de acceso e introduce tus credenciales nuevamente.'],
 limit:['Demasiados intentos','Por seguridad, espera un momento antes de intentar iniciar sesión otra vez.'],
 unavailable:['Acceso temporalmente no disponible','El servicio no está disponible en este momento. Intenta nuevamente más tarde.']
};
function loginError(req,res,status,kind){
 const [title,message]=messages[kind];
 if(req.path==='/index'&&req.method==='POST')return res.status(status).render('login-error',{title,message,status});
 return res.status(status).send(kind==='origin'?'Forbidden':kind==='csrf'?'Solicitud no autorizada.':kind==='limit'?'Demasiadas solicitudes. Intenta de nuevo más tarde.':'Servicio temporalmente no disponible.');
}
module.exports={loginError};
