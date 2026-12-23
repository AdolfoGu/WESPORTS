const db=require('../database');
const {newId,row,rows}=require('./common');
const {BusinessError}=require('../errors/business-error');
const classifications=require('./classifications');
const variants=require('./variants');
const {inventory}=require('./inventory');
const movements=require('./movements');
const identity=require('./product-identity');
const imageFields='id,id AS _id,title,description,filename,path,originalname,mimetype,size,created_at,product_name AS "productName",category,brand,archived_at AS "archivedAt"';
const inventoryLink='EXISTS (SELECT 1 FROM inventory WHERE (variant_id IS NULL AND codigo=catalog.title) OR variant_id IN (SELECT id FROM product_variants WHERE product_id=catalog.id)) AS "hasInventory"';
const galleryCount='(SELECT count(*) FROM product_images WHERE product_id=catalog.id) AS "galleryCount"';
const variantCount='(SELECT count(*) FROM product_variants WHERE product_id=catalog.id) AS "variantCount"';
const lockById=(id,c)=>row('SELECT '+imageFields+' FROM catalog WHERE id=$1 FOR UPDATE',[id],c);
const hasInventory=(title,c)=>row('SELECT id FROM inventory WHERE (variant_id IS NULL AND codigo=$1) OR variant_id IN (SELECT v.id FROM product_variants v JOIN catalog p ON p.id=v.product_id WHERE p.title=$1) LIMIT 1',[title],c);
async function ensureUnlinked(title,c){if(await hasInventory(title,c))throw new BusinessError(409,'El modelo está vinculado al inventario. No se puede eliminar ni cambiar su código mientras exista el registro de inventario.');}
const sortSql=Object.freeze({code:'title ASC,id ASC','code-desc':'title DESC,id ASC',name:'lower(coalesce(product_name,title)) ASC,title ASC,id ASC',newest:'created_at DESC NULLS LAST,title ASC,id ASC'});
const fold=field=>"translate(lower("+field+"),'áéíóúüñ','aeiouun')";
async function pageCatalog(f){
 const args=[],where=[],param=value=>{args.push(value);return '$'+args.length;};
 if(f.state==='active')where.push('archived_at IS NULL');else if(f.state==='archived')where.push('archived_at IS NOT NULL');
 if(f.category)where.push('category='+param(f.category));if(f.brand)where.push('brand='+param(f.brand));
 if(f.q){
  const q=fold(param(f.q)+'::text');
  const match=field=>'strpos('+fold(field)+','+q+')>0';
  where.push('('+match("concat_ws(' ',title,description,product_name,category,brand)")+' OR EXISTS(SELECT 1 FROM product_variants v WHERE v.product_id=catalog.id AND '+match("concat_ws(' ',v.sku,v.size_label,v.color_label,v.barcode)") +'))');
 }
 const clause=where.length?' WHERE '+where.join(' AND '):'';
 const sort=Object.hasOwn(sortSql,f.sort)?sortSql[f.sort]:sortSql.code;
 const size=[12,24,48].includes(f.size)?f.size:12;
 return db.transaction(async c=>{
  await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const total=(await row('SELECT count(*) AS n FROM catalog'+clause,args,c)).n;
  const pages=Math.max(1,Math.ceil(total/size)),page=Math.min(pages,Math.max(1,Number.isSafeInteger(f.page)?f.page:1));
  const records=await rows('SELECT '+imageFields+', '+inventoryLink+', '+variantCount+', '+galleryCount+' FROM catalog'+clause+' ORDER BY '+sort+' LIMIT $'+(args.length+1)+' OFFSET $'+(args.length+2),[...args,size,(page-1)*size],c);
  return {records,total,pages,page,size};
 });
}
const images={
 page:pageCatalog,
 all:(state='all')=>{const where=state==='active'?' WHERE archived_at IS NULL':state==='archived'?' WHERE archived_at IS NOT NULL':'';return rows('SELECT '+imageFields+', '+inventoryLink+', '+variantCount+', '+galleryCount+' FROM catalog'+where+' ORDER BY title');},
 setArchived:(id,archive)=>db.transaction(async c=>{await identity.lockIdentity(c);const current=await lockById(id,c);if(!current)return null;if(typeof archive!=='boolean')throw new BusinessError(400,'Estado inválido.');return row('UPDATE catalog SET archived_at=CASE WHEN $2::boolean THEN coalesce(archived_at,now()) ELSE NULL END WHERE id=$1 RETURNING '+imageFields,[id,archive],c);}),
 byId:id=>row('SELECT '+imageFields+', '+inventoryLink+', '+variantCount+', '+galleryCount+' FROM catalog WHERE id=$1',[id]),
 lockProduct:(title,c)=>row('SELECT id,archived_at AS "archivedAt" FROM catalog WHERE title=$1 FOR UPDATE',[title],c),
 lockCode:(title,c)=>row('SELECT id,archived_at AS "archivedAt" FROM catalog WHERE title=$1 FOR SHARE',[title],c),
 lockForSale:(code,variantId,c)=>variantId?row('SELECT p.id,p.archived_at AS "archivedAt" FROM catalog p JOIN product_variants v ON v.product_id=p.id WHERE v.id=$1 FOR SHARE OF p',[variantId],c):images.lockCode(code,c),
 byTitle:title=>row('SELECT '+imageFields+' FROM catalog WHERE title=$1',[title]),
 create:async (data,client=db)=>{
  if(client===db)return db.transaction(c=>images.create(data,c));
  await identity.lockIdentity(client);
  const {title,description,filename,path,originalname,mimetype,size,id=newId(),productName=null,category=null,brand=null}=data;
  await identity.checkModelCode(client,title);
  return row('INSERT INTO catalog(id,title,description,filename,path,originalname,mimetype,size,product_name,category,brand) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING '+imageFields,[id,title,description,filename,path,originalname,mimetype,size,productName,await classifications.resolve('category',category,client),await classifications.resolve('brand',brand,client)],client);
 },
 createWithVariants:(data,entries,stocks=[],actor)=>db.transaction(async c=>{
  const product=await images.create(data,c),created=new Map();
  for(const entry of entries){try{const variant=await variants.insert(product.id,entry,c);created.set(entry.sku,variant.id);}catch(e){throw variants.variantError(e);}}
  if(stocks.length){
   if(await row('SELECT id FROM inventory WHERE codigo=$1 FOR UPDATE',[product.title],c))throw new BusinessError(409,'Ya existe inventario histórico para ese código. Registra el producto sin stock inicial y concilia desde Inventario.');
   await movements.context(c,{actor,reason:'Alta integrada de producto'});
   for(const stock of stocks){
    const variantId=stock.sku===null?null:created.get(stock.sku);if(stock.sku!==null&&!variantId)throw new BusinessError(400,'Variante inicial inválida.');
    try{await inventory.create({codigo:stock.sku??product.title,descripcion:product.description,cantidad:stock.cantidad,minStock:stock.minStock,priceCents:stock.priceCents,costCents:stock.costCents,variantId},c);}
    catch(e){if(e.code==='23505')throw new BusinessError(409,'Ya existe inventario con el código o SKU indicado. No se guardó el producto.');throw e;}
   }
  }
  return product;
 }),
 edit:(id,title,description,metadata={})=>db.transaction(async c=>{await identity.lockIdentity(c);const current=await lockById(id,c);if(!current)return null;if(current.archivedAt)throw new BusinessError(409,'Reactiva el producto antes de modificarlo.');if(current.title!==title){await ensureUnlinked(current.title,c);await identity.ensureNoCommercialHistory(c,current.title,'model');await identity.checkModelCode(c,title,id);}return row('UPDATE catalog SET title=$2,description=$3,product_name=$4,category=$5,brand=$6 WHERE id=$1 RETURNING '+imageFields,[id,title,description,metadata.productName===undefined?current.productName:metadata.productName,metadata.category===undefined?current.category:await classifications.resolve('category',metadata.category,c),metadata.brand===undefined?current.brand:await classifications.resolve('brand',metadata.brand,c)],c);}),
 remove:id=>db.transaction(async c=>{await identity.lockIdentity(c);const current=await lockById(id,c);if(!current)return null;if(current.archivedAt)throw new BusinessError(409,'El producto archivado se conserva para su historial.');await ensureUnlinked(current.title,c);await identity.ensureNoCommercialHistory(c,current.title,'model');if(await row('SELECT id FROM product_variants WHERE product_id=$1 LIMIT 1',[id],c))throw new BusinessError(409,'El modelo tiene variantes. Elimina primero sus variantes.');if(await row('SELECT id FROM product_images WHERE product_id=$1 LIMIT 1',[id],c))throw new BusinessError(409,'El modelo tiene imágenes adicionales. Retíralas antes de eliminarlo.');return row('DELETE FROM catalog WHERE id=$1 RETURNING '+imageFields,[id],c);})
};
module.exports={images,imageFields};
