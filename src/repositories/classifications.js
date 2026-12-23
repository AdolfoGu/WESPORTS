const db=require('../database'),{row,rows}=require('./common'),{BusinessError}=require('../errors/business-error');
const mapping={category:['product_categories','category'],brand:['product_brands','brand']};
function config(kind){if(!Object.hasOwn(mapping,kind))throw new BusinessError(400,'Tipo de clasificación inválido.');return mapping[kind];}
function name(value){if(typeof value!=='string'||!value.trim()||value.length>100||/[\u0000-\u001f\u007f]/.test(value))throw new BusinessError(400,'Nombre inválido (1 a 100 caracteres).');return value.trim();}
async function list(kind){const [table,column]=config(kind);return rows('SELECT t.name,(SELECT count(*) FROM catalog c WHERE c.'+column+'=t.name) AS used FROM '+table+' t ORDER BY lower(t.name),t.name');}
async function all(){const [categories,brands]=await Promise.all([list('category'),list('brand')]);return {categories,brands};}
async function resolve(kind,value,c=db){if(value===undefined||value===null)return value;const [table]=config(kind);const found=await row('SELECT name FROM '+table+' WHERE lower(name)=lower($1)',[name(value)],c);if(!found)throw new BusinessError(409,'La categoría o marca no existe. Regístrala en Clasificaciones.');return found.name;}
async function change({kind,action,original,value}){
 const [table]=config(kind);
 try{
  if(action==='create')return await row('INSERT INTO '+table+'(name) VALUES($1) RETURNING name',[name(value)]);
  if(action==='rename'||action==='delete'){
   const old=name(original);const result=action==='rename'?await row('UPDATE '+table+' SET name=$2 WHERE name=$1 RETURNING name',[old,name(value)]):await row('DELETE FROM '+table+' WHERE name=$1 RETURNING name',[old]);
   if(!result)throw new BusinessError(404,'La clasificación ya no existe.');return result;
  }
  throw new BusinessError(400,'Acción inválida.');
 }catch(e){if(e.code==='23505')throw new BusinessError(409,'Ya existe una clasificación con ese nombre.');if(e.code==='23503')throw new BusinessError(409,'No se puede eliminar una clasificación utilizada por productos.');throw e;}
}
module.exports={all,list,resolve,change};
