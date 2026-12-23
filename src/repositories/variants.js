const db=require('../database'),{newId,row,rows}=require('./common'),{BusinessError}=require('../errors/business-error'),{validId}=require('../validators/identity'),{variantData}=require('../validators/variant');
const identity=require('./product-identity');
const fields='id,product_id AS "productId",sku,size_label AS size,color_label AS color,barcode';
const insert=async(productId,data,c)=>{await identity.lockIdentity(c);await identity.checkSku(c,data.sku);return row('INSERT INTO product_variants(id,product_id,sku,size_label,color_label,barcode) VALUES($1,$2,$3,$4,$5,$6) RETURNING '+fields,[newId(),productId,data.sku,data.size,data.color,data.barcode],c);};
function variantError(e){if(e.code==='23505'){if(e.constraint==='variant_sku_ci')return new BusinessError(409,'El SKU ya existe.');if(e.constraint==='variant_barcode_unique')return new BusinessError(409,'El código de barras ya existe.');if(e.constraint==='variant_combination_ci')return new BusinessError(409,'Ya existe una variante con esa talla y color.');}return e;}
const list=productId=>rows('SELECT '+fields+', EXISTS(SELECT 1 FROM inventory WHERE variant_id=product_variants.id) AS "hasInventory" FROM product_variants WHERE product_id=$1 ORDER BY lower(sku),sku',[productId]);
const stockOptions=()=>rows('SELECT v.id,v.sku,v.size_label AS size,v.color_label AS color,p.title AS "productCode" FROM product_variants v JOIN catalog p ON p.id=v.product_id WHERE p.archived_at IS NULL AND NOT EXISTS(SELECT 1 FROM inventory i WHERE i.variant_id=v.id) ORDER BY p.title,v.sku');
const lockForStock=(productId,variantId,c)=>row('SELECT '+fields+' FROM product_variants WHERE product_id=$1 AND id=$2 FOR UPDATE',[productId,variantId],c);
async function change(productId,body){
 if(!validId(productId))throw new BusinessError(404,'Producto inexistente.');
 const action=body.action;
 if(!['create','edit','delete'].includes(action))throw new BusinessError(400,'Acción inválida.');
 if(action!=='create'&&!validId(body.variantId))throw new BusinessError(404,'Variante inexistente.');
 if(action==='delete'&&body.confirm!=='yes')throw new BusinessError(400,'Confirma la eliminación.');
 const data=action==='delete'?null:variantData(body);
 try{
  return await db.transaction(async c=>{
   await identity.lockIdentity(c);
   const product=await row('SELECT id,archived_at FROM catalog WHERE id=$1 FOR SHARE',[productId],c);if(!product)throw new BusinessError(404,'Producto inexistente.');if(product.archived_at)throw new BusinessError(409,'Reactiva el producto antes de modificar sus variantes.');
   let result;
   if(action==='create')result=await insert(productId,data,c);
   if(action==='edit'||action==='delete'){
    const current=await lockForStock(productId,body.variantId,c);if(!current)throw new BusinessError(404,'Variante inexistente en este producto.');
    if(await row('SELECT id FROM inventory WHERE variant_id=$1 OR (variant_id IS NULL AND lower(codigo)=lower($2))',[current.id,current.sku],c))throw new BusinessError(409,'La variante tiene inventario asociado o pendiente de conciliación.');
    if(action==='delete'||current.sku!==data.sku)await identity.ensureNoCommercialHistory(c,current.sku,'variant');
    if(action==='edit'&&current.sku!==data.sku)await identity.checkSku(c,data.sku,current.id);
   }
   if(action==='edit')result=await row('UPDATE product_variants SET sku=$3,size_label=$4,color_label=$5,barcode=$6 WHERE product_id=$1 AND id=$2 RETURNING '+fields,[productId,body.variantId,data.sku,data.size,data.color,data.barcode],c);
   if(action==='delete')result=await row('DELETE FROM product_variants WHERE product_id=$1 AND id=$2 RETURNING '+fields,[productId,body.variantId],c);
   if(!result)throw new BusinessError(404,'Variante inexistente en este producto.');
   return result;
  });
 }catch(e){
  if(e.code==='23505')throw variantError(e);
  if(e.code==='23503')throw new BusinessError(409,'La variante o producto tiene referencias relacionadas.');
  throw e;
 }
}
module.exports={list,change,insert,variantError,stockOptions,lockForStock};
