const fs=require('node:fs/promises'),path=require('node:path'),{randomUUID}=require('node:crypto');
const db=require('../database'),{images}=require('../repositories/catalog'),{uploadsDir}=require('../config/paths');
const {BusinessError}=require('../errors/business-error'),{code,text}=require('../validators/business'),{productMetadata}=require('../validators/product');
const {normalizeImage}=require('./normalize-image');
const header=['codigo','descripcion','nombre','categoria','marca','imagen'];
const fail=message=>{throw new BusinessError(400,message);};
function parseCsv(buffer){
 if(!Buffer.isBuffer(buffer)||buffer.length>65536)fail('El CSV debe tener hasta 64 KiB.');
 let source;try{source=new TextDecoder('utf-8',{fatal:true}).decode(buffer).replace(/^\uFEFF/,'');}catch{fail('Guarda la plantilla como CSV UTF-8.');}
 const first=source.split(/\r?\n/,1)[0],separator=first.includes(';')?';':',';
 const records=[];let row=[],field='',quoted=false,closed=false;
 function cell(){row.push(field);field='';closed=false;}
 function line(){cell();if(row.some(x=>x.trim()))records.push(row);row=[];}
 for(let i=0;i<source.length;i++){
  const ch=source[i];
  if(quoted){if(ch==='"'){if(source[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=ch;continue;}
  if(ch===separator){cell();continue;}
  if(ch==='\n'||ch==='\r'){if(ch==='\r'&&source[i+1]==='\n')i++;line();continue;}
  if(closed)fail('CSV inválido: caracteres después de comillas.');
  if(ch==='"'){if(field)fail('CSV inválido: comillas inesperadas.');quoted=true;continue;}
  field+=ch;
 }
 if(quoted)fail('CSV inválido: comillas sin cerrar.');
 if(field||row.length||closed)line();
 if(!records.length||records[0].map(x=>x.trim().toLowerCase()).join('|')!==header.join('|'))fail('Usa las columnas de la plantilla sin modificarlas.');
 if(records.length<2||records.length>11)fail('Incluye entre 1 y 10 productos por carga.');
 const seen=new Set(),names=new Set();
 return records.slice(1).map((fields,i)=>{
  try{
   if(fields.length!==6)fail('Se requieren seis columnas.');
   const [title,description,productName,category,brand,image]=fields;
   const parsed={title:code(title),description:text(description,500),...productMetadata({productName,category,brand}),image:image.trim()};
   if(/[\u0000-\u001f\u007f]/.test(parsed.title)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(parsed.description))fail('Caracteres de control no admitidos.');
   if(!/^[a-zA-Z0-9_.-]{1,120}\.(?:png|jpe?g)$/i.test(parsed.image))fail('Nombre de imagen inválido.');
   if(seen.has(parsed.title.toLowerCase()))fail('Código duplicado en el archivo.');
   if(names.has(parsed.image))fail('Cada fila necesita un archivo de imagen distinto.');
   seen.add(parsed.title.toLowerCase());names.add(parsed.image);return parsed;
  }catch(e){if(e instanceof BusinessError)fail('Registro '+(i+1)+': '+e.message);throw e;}
 });
}
async function importProducts(files){
 const template=files?.template?.[0],uploads=files?.images||[];
 if(!template||!template.originalname.toLowerCase().endsWith('.csv'))fail('Selecciona la plantilla CSV.');
 const products=parseCsv(template.buffer),byName=new Map();
 for(const file of uploads){if(byName.has(file.originalname))fail('Hay archivos de imagen duplicados.');byName.set(file.originalname,file);}
 if(byName.size!==products.length)fail('Selecciona exactamente una imagen por producto.');
 const prepared=[];
 for(const p of products){
  const file=await normalizeImage(byName.get(p.image),2*1024*1024),ext=file.ext;
  const filename=randomUUID()+ext;
  prepared.push({file,target:path.join(uploadsDir,filename),data:{title:p.title,description:p.description,productName:p.productName,category:p.category,brand:p.brand,filename,path:'/img/up/'+filename,originalname:file.originalname,mimetype:file.mimetype,size:file.size}});
 }
 const written=[];
 try{
  await fs.mkdir(uploadsDir,{recursive:true});
  await db.transaction(async c=>{
   for(const p of prepared){await images.create(p.data,c);}
   for(const p of prepared){await fs.writeFile(p.target,p.file.buffer,{flag:'wx'});written.push(p.target);}
  });
 }catch(e){
  for(const file of written)await fs.unlink(file).catch(()=>{});
  if(e.code==='23505')throw new BusinessError(409,'Ya existe un código de la plantilla. No se importó ningún producto.');
  if(e instanceof BusinessError&&e.status===409)throw new BusinessError(409,e.message+' No se importó ningún producto.');
  throw e;
 }
 return prepared.length;
}
module.exports={header,parseCsv,importProducts};
