const {BusinessError}=require('../errors/business-error');
const {can}=require('../permissions');
function discount(user,body={}){
 const raw=body.discountPercent;
 if(raw!==undefined&&raw!==''&&(typeof raw!=='string'||!/^\d{1,3}(?:\.\d{1,2})?$/.test(raw)))throw new BusinessError(400,'Descuento inválido: usa de 0 a 100 con hasta dos decimales.');
 const [whole,dec='']=(raw||'0').split('.');
 const bps=Number(whole)*100+Number(dec.padEnd(2,'0'));
 if(bps>10000)throw new BusinessError(400,'El descuento no puede superar el 100%.');
 if(!bps)return {bps:0,reason:null};
 if(!can(user,'pos:discount'))throw new BusinessError(403,'Sólo un administrador puede aplicar descuentos.');
 const reason=body.discountReason;
 if(typeof reason!=='string'||reason.trim().length<1||reason.trim().length>200||/[\u0000-\u001f\u007f]/.test(reason))throw new BusinessError(400,'Indica el motivo del descuento (hasta 200 caracteres).');
 return {bps,reason:reason.trim()};
}
const netPrice=(price,bps)=>Number((BigInt(price)*BigInt(10000-bps)+5000n)/10000n);
module.exports={discount,netPrice};
