const {BusinessError}=require('../errors/business-error');
function optional(value,max){
 if(value===undefined)return undefined;
 if(typeof value!=='string'||value.length>max||/[\u0000-\u001f\u007f]/.test(value))throw new BusinessError(400,'Datos de clasificación inválidos.');
 return value.trim()||null;
}
function productMetadata(body){return {productName:optional(body.productName,150),category:optional(body.category,100),brand:optional(body.brand,100)};}
module.exports={productMetadata};
