const db=require('../database'),{roles}=require('../permissions'),{validId}=require('../security'),{user}=require('../repositories');
async function main(){
 const [id,role,...rest]=process.argv.slice(2);
 if(rest.length||!validId(id)||!roles.includes(role))throw Error('Uso: node src/cli/set-role.js ID_USUARIO admin|ventas|almacen|consulta');
 await db();try{const updated=await user.setRole(id,role);if(!updated)throw Error('Usuario inexistente');console.log('Rol actualizado:',updated.id,updated.role);}finally{await db.close();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
