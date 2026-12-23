const {validId}=require('../security');
const {BusinessError}=require('../errors/business-error');
function quantity(value,allowZero=false){
 if(typeof value!=='string'||!/^\d+$/.test(value))throw new BusinessError(400,'Cantidad inválida.');
 const n=Number(value);if(!Number.isSafeInteger(n)||n<(allowZero?0:1))throw new BusinessError(400,'Cantidad inválida.');return n;
}
function id(value){if(!validId(value))throw new BusinessError(400,'Identificador inválido.');return value;}
module.exports={quantity,id};
