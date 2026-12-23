const db=require('../database');
const {newId,row,rows}=require('./common');
const inventoryFields='id,id AS _id,codigo,descripcion,cantidad,stock_revision AS "stockRevision",min_stock AS "minStock",price_cents AS "priceCents",cost_cents AS "costCents",variant_id AS "variantId",reserved_qty AS "reservedQty",cantidad-reserved_qty AS "availableQty"';
const variantDetails=', (SELECT p.title FROM product_variants v JOIN catalog p ON p.id=v.product_id WHERE v.id=inventory.variant_id) AS "productCode", (SELECT size_label FROM product_variants WHERE id=inventory.variant_id) AS "variantSize", (SELECT color_label FROM product_variants WHERE id=inventory.variant_id) AS "variantColor", (SELECT barcode FROM product_variants WHERE id=inventory.variant_id) AS "variantBarcode"';
const sortSql=Object.freeze({code:'i.codigo ASC,i.id ASC','code-desc':'i.codigo DESC,i.id ASC','qty-asc':'i."availableQty" ASC,i.codigo ASC,i.id ASC','qty-desc':'i."availableQty" DESC,i.codigo ASC,i.id ASC'});
const fold=field=>"translate(lower("+field+"),'áéíóúüñ','aeiouun')";
async function pageInventory(f){
 const args=[],where=[],param=value=>{args.push(value);return '$'+args.length;};
 if(f.product)where.push('p.title='+param(f.product));
 if(f.category)where.push('p.category='+param(f.category));if(f.brand)where.push('p.brand='+param(f.brand));
 if(f.state==='active')where.push('p.id IS NOT NULL AND p.archived_at IS NULL');
 if(f.state==='archived')where.push('p.archived_at IS NOT NULL');
 if(f.state==='unlinked')where.push('p.id IS NULL');
 if(f.stock==='empty')where.push('i."availableQty"=0');
 if(f.stock==='low')where.push('i."availableQty">0 AND i."availableQty"<=i."minStock"');
 if(f.stock==='reserved')where.push('i."reservedQty">0');
 if(f.stock==='available')where.push('i."availableQty">i."minStock"');
 if(f.q)where.push("strpos("+fold("concat_ws(' ',i.codigo,i.descripcion,i.\"productCode\",i.\"variantSize\",i.\"variantColor\",i.\"variantBarcode\",p.product_name,p.category,p.brand)")+","+fold(param(f.q)+'::text')+")>0");
 const clause=where.length?' WHERE '+where.join(' AND '):'';
 const from=' FROM (SELECT '+inventoryFields+variantDetails+' FROM inventory) i LEFT JOIN catalog p ON p.title=coalesce(i."productCode",i.codigo)';
 const size=[12,24,48].includes(f.size)?f.size:12,sort=Object.hasOwn(sortSql,f.sort)?sortSql[f.sort]:sortSql.code;
 return db.transaction(async c=>{
  await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const metrics=await row('SELECT count(*) AS total,count(*) FILTER (WHERE cantidad-reserved_qty=0) AS empty,count(*) FILTER (WHERE cantidad-reserved_qty>0 AND cantidad-reserved_qty<=min_stock) AS low,coalesce(sum(cantidad),0)::text AS physical,coalesce(sum(reserved_qty),0)::text AS reserved,coalesce(sum(cantidad-reserved_qty),0)::text AS available FROM inventory',[],c);
  const total=(await row('SELECT count(*) AS n'+from+clause,args,c)).n;
  const pages=Math.max(1,Math.ceil(total/size)),page=Math.min(pages,Math.max(1,Number.isSafeInteger(f.page)?f.page:1));
  const records=await rows('SELECT i.*,p.title AS "catalogTitle",p.path AS "catalogPath",p.archived_at AS "catalogArchivedAt",p.category AS "catalogCategory",p.brand AS "catalogBrand",(SELECT count(*) FROM product_variants v WHERE v.product_id=p.id) AS "catalogVariantCount"'+from+clause+' ORDER BY '+sort+' LIMIT $'+(args.length+1)+' OFFSET $'+(args.length+2),[...args,size,(page-1)*size],c);
  const images=records.filter(x=>x.catalogTitle!==null).map(x=>({title:x.catalogTitle,path:x.catalogPath,archivedAt:x.catalogArchivedAt,category:x.catalogCategory,brand:x.catalogBrand,variantCount:x.catalogVariantCount}));
  return {records,images,total,pages,page,size,metrics};
 });
}
const inventory={
 page:pageInventory,
 reservationHistory:id=>rows('SELECT id::text,before_qty AS "beforeQty",after_qty AS "afterQty",reason,occurred_at AS "occurredAt",actor_id AS "actorId" FROM inventory_reservation_events WHERE inventory_id=$1 ORDER BY id DESC LIMIT 20',[id]),
 all:()=>rows('SELECT '+inventoryFields+variantDetails+' FROM inventory ORDER BY codigo'),
 byId:id=>row('SELECT '+inventoryFields+variantDetails+' FROM inventory WHERE id=$1',[id]),
 create:({codigo,descripcion,cantidad,id=newId(),minStock=5,priceCents=null,costCents=null,variantId=null},client=db)=>row('INSERT INTO inventory(id,codigo,descripcion,cantidad,min_stock,price_cents,cost_cents,variant_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING '+inventoryFields,[id,codigo,descripcion,cantidad,minStock,priceCents,costCents,variantId],client)
};
module.exports={inventory,inventoryFields};
