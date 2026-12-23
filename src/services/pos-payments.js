const {BusinessError}=require('../errors/business-error');
const MAX=999999999;
function cents(raw){
 if(raw===undefined||raw==='')return 0;
 if(typeof raw!=='string'||!/^\d{1,7}(?:\.\d{1,2})?$/.test(raw))throw new BusinessError(400,'Importe inválido: usa pesos y hasta dos decimales.');
 const [whole,decimal='']=raw.split('.');
 return Number(whole)*100+Number(decimal.padEnd(2,'0'));
}
function payments(total,body={}){
 if(typeof total!=='bigint'||total<0n||total>BigInt(MAX))throw new BusinessError(409,'El importe supera el límite de una operación POS.');
 const due=Number(total),cash=cents(body.cash),card=cents(body.card),transfer=cents(body.transfer);
 if(card+transfer>due)throw new BusinessError(400,'Tarjeta y transferencia no pueden superar el total.');
 if(cash+card+transfer<due)throw new BusinessError(400,'El pago es insuficiente.');
 return {total:due,cash,card,transfer,change:cash+card+transfer-due};
}
module.exports={payments,MAX};
