const {pageError}=require('./utils/page-error');
// Autorización de negocio independiente de puesto y datos enviados por el cliente.
const grants=Object.freeze({
 admin:Object.freeze(['catalog:write','inventory:write','sales:write','orders:write','pos:discount','pos:credit']),
 ventas:Object.freeze(['sales:write','orders:write']),
 almacen:Object.freeze(['catalog:write','inventory:write']),
 consulta:Object.freeze([])
});
const roles=Object.freeze(Object.keys(grants));
function roleOf(user){return user&&typeof user.role==='string'&&roles.includes(user.role)?user.role:'consulta';}
function can(user,permission){return !!user&&grants[roleOf(user)].includes(permission);}
function requirePermission(permission){return (req,res,next)=>can(req.user,permission)?next():pageError(res,403,'No tienes permiso para realizar esta operación.');}
module.exports={roles,roleOf,can,requirePermission};
