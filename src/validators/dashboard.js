const {BusinessError}=require('../errors/business-error');
const periods=Object.freeze(['7','30','90']);
function period(value){
 if(value===undefined)return 30;
 if(typeof value!=='string'||!periods.includes(value))throw new BusinessError(400,'Periodo inválido. Selecciona 7, 30 o 90 días.');
 return Number(value);
}
module.exports={period,periods};
