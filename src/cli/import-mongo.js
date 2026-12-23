// Importación offline de exportaciones JSON. No conecta a MongoDB.
const fs=require('node:fs/promises'),path=require('node:path'),db=require('../database');
const {roles}=require('../permissions');
const maps=[
 ['users','users',['id','name','puesto','email','password_hash','role'],d=>{
  const hash=str(d.password);
  if(!/^\$2[aby]\$(?:0[4-9]|1[0-6])\$[./A-Za-z0-9]{53}$/.test(hash))throw Error('Hash bcrypt no reconocido o coste fuera de política');
  return [id(d._id),str(d.name),str(d.puesto),str(d.email).trim().toLowerCase(),hash,roles.includes(d.role)?d.role:'consulta'];
 }],
 ['images','catalog',['id','title','description','filename','path','originalname','mimetype','size','created_at'],d=>{
  const name=str(d.filename),mime=str(d.mimetype);
  if(!/^[a-zA-Z0-9_-]+\.(?:png|jpe?g)$/i.test(name)||d.path!=='/img/up/'+name||
     !((mime==='image/png'&&/\.png$/i.test(name))||(mime==='image/jpeg'&&/\.jpe?g$/i.test(name))))throw Error('Nombre, ruta o formato de imagen no admitido');
  return [id(d._id),str(d.title),str(d.description),name,d.path,str(d.originalname),mime,num(d.size,0,5242880),date(d.created_at)];
 }],
 ['inventarios','inventory',['id','codigo','descripcion','cantidad','stock_revision'],d=>[id(d._id),str(d.codigo),str(d.descripcion),num(d.cantidad),d.stockRevision===undefined?0:num(d.stockRevision)]],
 ['products','orders',['id','nombre','cliente','pedido','fecha','user_id'],d=>[id(d._id),str(d.Nombre),str(d.Cliente),str(d.Pedido),str(d.Fecha),id(d.Usuario)]],
 ['tshirts','order_items',['id','modelo','descripcion','talla','cantidad','user_id','order_id'],d=>[id(d._id),str(d.modelo),str(d.descripcion),str(d.talla),num(d.cantidad,1),id(d.Usuario),id(d.bitacora)]],
 ['ventas','sales',['id','cantidad','modelo','fecha','user_id','inventory_id','status','registered_at','cancelled_at','cancelled_by'],d=>{
  const status=d.status==null?'legacy':d.status;
  if(!['confirmed','cancelled','legacy'].includes(status))throw Error('Estado de venta no reconocido');
  const linked=d.inventoryId!=null;
  if((status==='legacy'&&linked)||(status!=='legacy'&&!linked))throw Error('Estado y vínculo de venta contradictorios');
  if(status!=='cancelled'&&(d.cancelledAt!=null||d.cancelledBy!=null))throw Error('Metadatos de cancelación contradictorios');
  return [id(d._id),num(d.CantidadV,1),str(d.Modelo),str(d.Fecha),id(d.Usuario),
   linked?id(d.inventoryId):null,status,d.registeredAt!=null?date(d.registeredAt):null,
   status==='cancelled'?date(d.cancelledAt):null,status==='cancelled'?id(d.cancelledBy):null];
 }]
];
function str(v){if(typeof v!=='string'||!v.trim()||v.includes('\0'))throw Error('Texto obligatorio inválido');return v;}
function id(v){const s=typeof v==='string'?v:v&&v.$oid;if(typeof s!=='string'||!/^[0-9a-f]{24}$/.test(s))throw Error('ID inválido');return s;}
function num(v,min=0,max=Number.MAX_SAFE_INTEGER){
 if(v&&typeof v==='object')v=v.$numberInt??v.$numberLong??v.$numberDouble??v.$numberDecimal;
 if(typeof v==='string'){if(!/^\d+$/.test(v))throw Error('Cantidad no entera');v=Number(v);}
 if(!Number.isSafeInteger(v)||v<min||v>max)throw Error('Cantidad fuera de rango');return v;
}
function date(v){
 if(v&&typeof v==='object')v=v.$date;
 if(v&&typeof v==='object')v=num(v.$numberLong,-8640000000000000,8640000000000000);
 if(typeof v!=='string'&&typeof v!=='number')throw Error('Fecha inválida');
 const d=new Date(v);if(!Number.isFinite(d.getTime()))throw Error('Fecha inválida');return d;
}
async function load(dir){
 const prepared=[];
 for(const [source,table,columns,convert] of maps){
  const data=JSON.parse(await fs.readFile(path.join(dir,source+'.json'),'utf8'));
  if(!Array.isArray(data))throw Error(source+'.json debe ser un arreglo JSON');
  const values=data.map((d,index)=>{try{return convert(d);}catch(e){throw Error(source+' registro '+(index+1)+': '+e.message);}});
  prepared.push({source,table,columns,values});
 }
 return prepared;
}
async function importSnapshot(dir,{apply=false}={}){
 const prepared=await load(dir);
 const counts=Object.fromEntries(prepared.map(p=>[p.table,p.values.length]));
 const dryRun=Symbol('dry-run');
 try{
  await db.transaction(async c=>{
   // Bloquear escrituras concurrentes y rechazar destinos con datos existentes.
   await c.query('LOCK TABLE users,catalog,inventory,orders,order_items,sales IN SHARE ROW EXCLUSIVE MODE');
   for(const {table} of prepared){
    if((await c.query('SELECT 1 FROM '+table+' LIMIT 1')).rowCount)throw Error('Destino no vacío: '+table);
   }
   for(const {source,table,columns,values} of prepared){
    const sql='INSERT INTO '+table+'('+columns.join(',')+') VALUES('+columns.map((_,i)=>'$'+(i+1)).join(',')+')';
    for(let i=0;i<values.length;i++){
     try{await c.query(sql,values[i]);}catch(e){throw Error(source+' registro '+(i+1)+': restricción SQL '+(e.code||'desconocida'));}
    }
    const actual=(await c.query('SELECT count(*) AS total FROM '+table)).rows[0].total;
    if(actual!==values.length)throw Error('Conteo incompatible: '+table);
   }
   if(!apply)throw dryRun;
  });
 }catch(e){if(e!==dryRun)throw e;}
 return {mode:apply?'aplicado':'simulación revertida',counts};
}
async function main(){
 const args=process.argv.slice(2),apply=args.includes('--apply');
 const positional=args.filter(x=>x!=='--apply');
 if(positional.length!==2||positional[0]!=='--from'||args.length!==(apply?3:2))throw Error('Uso: node src/cli/import-mongo.js --from DIRECTORIO [--apply]');
 await db();
 try{console.log(JSON.stringify(await importSnapshot(positional[1],{apply}),null,2));}finally{await db.close();}
}
if(require.main===module)main().catch(e=>{console.error('Importación detenida:',e.message);process.exitCode=1;});
module.exports={importSnapshot};
