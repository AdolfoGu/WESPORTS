const {row}=require('./common'),{BusinessError}=require('../errors/business-error');
// Namespace separate from the bigint advisory locks used for sale request IDs.
// All normal product/SKU identity writers acquire this transaction lock before row locks.
// Existing historical conflicts are not rewritten. Direct SQL/import-mongo is outside this contract.
const lockIdentity=c=>c.query('SELECT pg_advisory_xact_lock(87231,21073)');
async function checkModelCode(c,code,except=null){
 if(await row('SELECT id FROM catalog WHERE lower(title)=lower($1) AND ($2::text IS NULL OR id<>$2) LIMIT 1',[code,except],c))throw new BusinessError(409,'El código del modelo ya existe (sin distinguir mayúsculas).');
 if(await row('SELECT id FROM product_variants WHERE lower(sku)=lower($1) LIMIT 1',[code],c))throw new BusinessError(409,'El código del modelo coincide con un SKU existente.');
}
async function checkSku(c,sku,except=null){
 if(await row('SELECT id FROM product_variants WHERE lower(sku)=lower($1) AND ($2::text IS NULL OR id<>$2) LIMIT 1',[sku,except],c))throw new BusinessError(409,'El SKU ya existe.');
 if(await row('SELECT id FROM catalog WHERE lower(title)=lower($1) LIMIT 1',[sku],c))throw new BusinessError(409,'El SKU coincide con un código de producto existente.');
}
async function ensureNoCommercialHistory(c,code,kind){
 const sale=await row('SELECT id FROM sales WHERE lower(modelo)=lower($1) OR ($2::boolean AND lower(variant_product_code)=lower($1)) LIMIT 1',[code,kind==='model'],c);
 const order=await row('SELECT id FROM order_items WHERE lower(modelo)=lower($1) LIMIT 1',[code],c);
 if(sale||order)throw new BusinessError(409,'El código tiene historial de ventas o pedidos. Conserva su identidad; archiva el producto en lugar de eliminarlo.');
}
async function ensureOrderCode(c,code){
 const matches=await c.query("SELECT id,archived_at FROM catalog WHERE lower(title)=lower($1) UNION ALL SELECT p.id,p.archived_at FROM product_variants v JOIN catalog p ON p.id=v.product_id WHERE lower(v.sku)=lower($1)",[code]);
 if(matches.rows.length>1)throw new BusinessError(409,'El código es ambiguo. Revisa el catálogo antes de registrar el pedido.');
 if(matches.rows[0]?.archived_at)throw new BusinessError(409,'El producto está archivado. Reactívalo antes de modificar el pedido.');
 // Historical orders with unknown codes remain supported.
}
module.exports={lockIdentity,checkModelCode,checkSku,ensureNoCommercialHistory,ensureOrderCode};
