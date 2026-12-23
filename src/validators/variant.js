const {BusinessError}=require('../errors/business-error');
const invalid=message=>{throw new BusinessError(400,message);};
function optional(value,label,max){
 if(value===undefined||value===null)return null;
 if(typeof value!=='string'||value.length>max||/[\u0000-\u001f\u007f]/.test(value))invalid(label+' inválido.');
 return value.trim()||null;
}
function variantData(body){
 const sku=optional(body.sku,'SKU',100),size=optional(body.size,'Talla',60),color=optional(body.color,'Color',60),barcode=optional(body.barcode,'Código de barras',14);
 if(!sku||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(sku))invalid('SKU obligatorio: letras, números, puntos, guiones o guion bajo.');
 if(barcode&&!/^[0-9]{8,14}$/.test(barcode))invalid('Código de barras: de 8 a 14 dígitos, o vacío.');
 return {sku,size,color,barcode};
}
// Flat multipart fields: up to 10 optional initial variants, no untrusted nested object.
function initialVariants(body){
 const rows=new Map();
 for(const [key,value] of Object.entries(body)){
  if(!key.startsWith('initialVariant'))continue;
  const match=/^initialVariant([0-9])_(sku|size|color|barcode)$/.exec(key);
  if(!match||typeof value!=='string')invalid('Campos de variantes iniciales inválidos.');
  const [,index,field]=match;
  if(!rows.has(index))rows.set(index,{});
  rows.get(index)[field]=value;
 }
 return [...rows.entries()].sort(([a],[b])=>Number(a)-Number(b)).filter(([,v])=>Object.values(v).some(s=>s.trim()!=='')).map(([index,v])=>{
  try{return variantData(v);}catch(e){if(e instanceof BusinessError)invalid('Variante '+(Number(index)+1)+': '+e.message);throw e;}
 });
}
module.exports={variantData,initialVariants};
