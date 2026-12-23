const path=require('node:path'),fs=require('node:fs/promises');
const {randomUUID}=require('node:crypto');
const {normalizeImage}=require('../services/normalize-image');
const {images}=require('../repositories');
const {code,text}=require('../validators/business');
const {productMetadata}=require('../validators/product');
const {missing,success}=require('../utils/http');
const {uploadsDir}=require('../config/paths');
const {BusinessError}=require('../errors/business-error');
const bulk=require('../services/catalog-import');
const classifications=require('../repositories/classifications');
const variants=require('../repositories/variants');
const gallery=require('../repositories/gallery');
const {initialVariants}=require('../validators/variant');
const {initialStock}=require('../validators/initial-stock');
const {can}=require('../permissions');
const {catalogQuery,catalogHref}=require('../validators/catalog-query');
async function catalogView(res,query,status=200,operationError){
 const filters=catalogQuery(query),[result,options]=await Promise.all([images.page(filters),classifications.all()]);
 filters.page=result.page;
 return res.status(status).render('catalogo',{images:result.records,catalogState:filters.state,filters,pagination:result,...options,catalogHref,operationError});
}
async function catalogConflict(res,e){if(!(e instanceof BusinessError)||e.status!==409)throw e;return catalogView(res,{estado:'all'},409,e.message);}
const list=async(req,res)=>catalogView(res,req.query);
const lifecycle=async(req,res)=>{
 if(!['archive','restore'].includes(req.body.operation))return res.status(400).send('Estado inválido.');
 const archive=req.body.operation==='archive';if(!await images.setArchived(req.params.id,archive))return missing(res);
 success(req,res,archive?'/catalogo?estado=archived':'/catalogo',archive?'Producto archivado. Su historial y existencias se conservan.':'Producto reactivado.');
};

const uploadPage=async(req,res,next)=>{try{res.render('upimg',await classifications.all());}catch(e){next(e);}};

const upload=async(req,res)=>{
 const title=code(req.body.title),description=text(req.body.description,500),file=await normalizeImage(req.file,5*1024*1024),ext=file.ext;
 let metadata,entries,stocks;try{metadata=productMetadata(req.body);entries=initialVariants(req.body);stocks=initialStock(req.body,entries,can(req.user,'inventory:write'));}catch(e){if(!(e instanceof BusinessError))throw e;return res.status(e.status).render('upimg',{...await classifications.all(),operationError:e.message});}
 const filename=randomUUID()+ext,target=path.join(uploadsDir,filename);
 await fs.mkdir(uploadsDir,{recursive:true});await fs.writeFile(target,file.buffer,{flag:'wx'});
 try{await images.createWithVariants({title,description,filename,path:'/img/up/'+filename,originalname:file.originalname,mimetype:file.mimetype,size:file.size,...metadata},entries,stocks,req.user.id);}
 catch(e){await fs.unlink(target).catch(()=>{});if(e instanceof BusinessError||e.code==='23503'||e.code==='23505')return res.status(409).render('upimg',{...await classifications.all(),operationError:e instanceof BusinessError?e.message:e.code==='23505'?'El código del modelo ya existe.':'La categoría o marca fue modificada. Actualiza las opciones.'});throw e;}
 success(req,res,'/catalogo',stocks.length?'Producto, variantes e inventario inicial guardados correctamente':entries.length?'Modelo y '+entries.length+' variante(s) guardados correctamente':'Elemento guardado correctamente');
};

const detail=async(req,res)=>{
 const image=await images.byId(req.params.id);if(!image)return missing(res);res.render('image',{image,variants:await variants.list(image.id),gallery:await gallery.list(image.id)});
};

const editPage=async(req,res)=>{
 const image=await images.byId(req.params.id);if(!image)return missing(res);res.render('editarcatalogo',{image,...await classifications.all()});
};

const edit=async(req,res)=>{
 try{if(!await images.edit(req.params.id,code(req.body.title),text(req.body.description,500),productMetadata(req.body)))return missing(res);}catch(e){return catalogConflict(res,e);}
 success(req,res,'/catalogo','Editado correctamente');
};

const remove=async(req,res)=>{
 let image;try{image=await images.remove(req.params.id);}catch(e){return catalogConflict(res,e);}if(!image)return missing(res);
 if(/^[a-zA-Z0-9_-]+\.(?:png|jpe?g)$/i.test(image.filename))await fs.unlink(path.join(uploadsDir,image.filename)).catch(e=>{if(e.code!=='ENOENT')throw e;});
 success(req,res,'/catalogo','Eliminado correctamente');
};

const bulkPage=(req,res)=>res.render('catalog-import');
const template=(req,res)=>res.type('text/csv; charset=utf-8').attachment('wesports-productos.csv').send('\uFEFF'+bulk.header.join(',')+'\r\n');
const importProducts=async(req,res)=>{
 try{const count=await bulk.importProducts(req.files);success(req,res,'/catalogo','Carga masiva completada: '+count+' productos registrados.');}
 catch(e){if(e.code==='23503')return res.status(409).render('catalog-import',{operationError:'La clasificación cambió durante la carga. No se guardó el lote.'});if(!(e instanceof BusinessError))throw e;return res.status(e.status).render('catalog-import',{operationError:e.message});}
};
const classificationPage=async(req,res)=>res.render('classifications',await classifications.all());
const classificationChange=async(req,res)=>{
 const action=req.body.operation??req.body.action;
 try{if(action==='delete'&&req.body.confirm!=='yes')throw new BusinessError(400,'Confirma la eliminación.');await classifications.change({kind:req.body.kind,action,original:req.body.original,value:req.body.value});success(req,res,'/catalogo','Clasificación actualizada correctamente.');}
 catch(e){if(!(e instanceof BusinessError))throw e;return res.status(e.status).render('classifications',{...await classifications.all(),operationError:e.message});}
};
const variantPage=async(req,res)=>{const image=await images.byId(req.params.id);if(!image)return missing(res);res.render('variants',{image,variants:await variants.list(image.id)});};
const variantChange=async(req,res)=>{
 const image=await images.byId(req.params.id);if(!image)return missing(res);
 try{await variants.change(image.id,{...req.body,action:req.body.operation??req.body.action});success(req,res,'/catalogo','Variante actualizada correctamente.');}
 catch(e){if(!(e instanceof BusinessError))throw e;return res.status(e.status).render('variants',{image,variants:await variants.list(image.id),operationError:e.message});}
};
const galleryView=async(res,id,status=200,operationError)=>{
 const image=await images.byId(id);if(!image)return missing(res);
 res.status(status).render('gallery',{image,gallery:await gallery.list(id),operationError});
};
const galleryPage=async(req,res)=>galleryView(res,req.params.id);
const galleryUpload=async(req,res)=>{
 const file=await normalizeImage(req.file,5*1024*1024),ext=file.ext;
 const filename=randomUUID()+ext,target=path.join(uploadsDir,filename);
 await fs.mkdir(uploadsDir,{recursive:true});await fs.writeFile(target,file.buffer,{flag:'wx'});
 try{await gallery.add(req.params.id,{filename,path:'/img/up/'+filename,originalname:file.originalname,mimetype:file.mimetype,size:file.size});}
 catch(e){await fs.unlink(target).catch(()=>{});if(e instanceof BusinessError)return galleryView(res,req.params.id,e.status,e.message);throw e;}
 success(req,res,'/catalogo','Imagen adicional guardada.');
};
const galleryChange=async(req,res)=>{
 let removed;try{removed=await gallery.change(req.params.id,req.body);}catch(e){if(e instanceof BusinessError)return galleryView(res,req.params.id,e.status,e.message);throw e;}
 if(removed&&/^[a-zA-Z0-9_-]+\.(?:png|jpe?g)$/i.test(removed.filename))await fs.unlink(path.join(uploadsDir,removed.filename)).catch(e=>{if(e.code!=='ENOENT')throw e;});
 success(req,res,'/catalogo',removed?'Imagen eliminada.':'Imagen principal actualizada.');
};
module.exports={list,lifecycle,uploadPage,upload,detail,editPage,edit,remove,bulkPage,template,importProducts,classificationPage,classificationChange,variantPage,variantChange,galleryPage,galleryUpload,galleryChange};
