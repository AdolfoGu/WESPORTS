const {BusinessError}=require('../errors/business-error'),{quantity}=require('./quantity'),{cents}=require('./money');
function initialStock(body,variants,allowed){
 const groups=new Map();
 for(const [key,value] of Object.entries(body)){
  if(!key.startsWith('initialStock')&&!key.startsWith('initialBase'))continue;
  const match=/^(initialBase|initialStock[0-9])_(qty|min|price|cost)$/.exec(key);
  if(!match||typeof value!=='string')throw new BusinessError(400,'Campos de inventario inicial inválidos.');
  const [,group,field]=match;if(!groups.has(group))groups.set(group,{});groups.get(group)[field]=value;
 }
 const result=[];
 for(const [group,data] of groups){
  if(!Object.values(data).some(v=>v.trim()!==''))continue;
  if(!allowed)throw new BusinessError(403,'Sin permiso para registrar inventario inicial.');
  let sku=null;
  if(group==='initialBase'){if(variants.length)throw new BusinessError(400,'Con variantes, registra las existencias por SKU, no también en el modelo.');}
  else{sku=body['initialVariant'+group.slice(-1)+'_sku']?.trim();if(!sku||!variants.some(v=>v.sku===sku))throw new BusinessError(400,'Registra un SKU válido antes de indicar sus existencias.');}
  result.push({sku,cantidad:quantity(data.qty,true),minStock:data.min?quantity(data.min,true):5,priceCents:cents(data.price),costCents:cents(data.cost)});
 }
 if(new Set(result.map(x=>x.sku)).size!==result.length)throw new BusinessError(400,'Inventario inicial repetido.');
 return result;
}
module.exports={initialStock};
