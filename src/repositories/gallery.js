const db=require('../database'),{row,rows,newId}=require('./common'),{BusinessError}=require('../errors/business-error'),{validId}=require('../validators/identity');
const fields='id,product_id AS "productId",slot,filename,path,originalname,mimetype,size';
const list=productId=>rows('SELECT '+fields+' FROM product_images WHERE product_id=$1 ORDER BY slot',[productId]);
async function lockProduct(c,id){
 const p=await row('SELECT id,filename,path,originalname,mimetype,size,archived_at FROM catalog WHERE id=$1 FOR UPDATE',[id],c);
 if(!p)throw new BusinessError(404,'Modelo inexistente.');if(p.archived_at)throw new BusinessError(409,'Reactiva el producto antes de modificar sus imágenes.');
 return p;
}
const add=(productId,data)=>db.transaction(async c=>{
 await lockProduct(c,productId);
 const used=new Set((await rows('SELECT slot FROM product_images WHERE product_id=$1',[productId],c)).map(x=>x.slot));
 const slot=[1,2,3,4,5].find(x=>!used.has(x));if(!slot)throw new BusinessError(409,'Máximo cinco imágenes adicionales por producto.');
 return row('INSERT INTO product_images(id,product_id,slot,filename,path,originalname,mimetype,size) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING '+fields,[newId(),productId,slot,data.filename,data.path,data.originalname,data.mimetype,data.size],c);
});
const change=(productId,{operation,imageId,confirm})=>db.transaction(async c=>{
 if(!validId(imageId))throw new BusinessError(400,'Imagen inválida.');
 if(!['primary','delete'].includes(operation))throw new BusinessError(400,'Operación inválida.');
 if(operation==='delete'&&confirm!=='yes')throw new BusinessError(400,'Confirma la eliminación.');
 const p=await lockProduct(c,productId);
 const selected=await row('SELECT '+fields+' FROM product_images WHERE id=$1 AND product_id=$2 FOR UPDATE',[imageId,productId],c);
 if(!selected)throw new BusinessError(404,'Imagen no encontrada en este modelo.');
 if(operation==='delete')return row('DELETE FROM product_images WHERE id=$1 RETURNING '+fields,[imageId],c);
 // Intercambiar metadatos dentro de una transacción sin mover archivos.
 await c.query('UPDATE catalog SET filename=$2,path=$3,originalname=$4,mimetype=$5,size=$6 WHERE id=$1',[productId,selected.filename,selected.path,selected.originalname,selected.mimetype,selected.size]);
 await c.query('UPDATE product_images SET filename=$2,path=$3,originalname=$4,mimetype=$5,size=$6 WHERE id=$1',[imageId,p.filename,p.path,p.originalname,p.mimetype,p.size]);
 return null;
});
module.exports={list,add,change};
