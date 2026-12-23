const {BusinessError}=require('../errors/business-error');
// MXN, centavos enteros. Ausencia distinta de precio cero.
function cents(value){
 if(value===undefined||value==='')return null;
 if(typeof value!=='string'||!/^\d{1,7}(?:\.\d{1,2})?$/.test(value))throw new BusinessError(400,'Importe inválido. Usa hasta dos decimales.');
 const [whole,decimal='']=value.split('.');
 return Number(whole)*100+Number(decimal.padEnd(2,'0'));
}
function decimal(value){if(value==null)return '';const n=BigInt(value);return (n/100n).toString()+'.'+(n%100n).toString().padStart(2,'0');}
function money(value){
 if(value==null)return 'Sin registrar';
 const n=BigInt(value),abs=n<0n?-n:n;
 return (n<0n?'-':'')+'$'+new Intl.NumberFormat('es-MX').format(abs/100n)+'.'+String(abs%100n).padStart(2,'0')+' MXN';
}
module.exports={cents,decimal,money};
