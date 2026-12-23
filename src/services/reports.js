const repo=require('../repositories/reports');
const {filters}=require('../validators/reports');
const {money}=require('../validators/money');
const {roleOf,can}=require('../permissions');
const {validId}=require('../validators/identity');
const {BusinessError}=require('../errors/business-error');
const MAX_ROWS=5000;
const labels={confirmed:'Confirmada',cancelled:'Cancelada',baseline:'Saldo de migración',initial:'Alta',adjustment:'Ajuste',sale:'Venta',cancel:'Cancelación',deletion:'Baja'};
function totals(){return {confirmed:0,cancelled:0,units:0n,priced:0,complete:0,revenue:null,margin:null,coveredRevenue:0n};}
function add(t,r){
 if(r.status==='cancelled'){t.cancelled++;return;}
 t.confirmed++;const n=BigInt(r.units);t.units+=n;
 if(r.price!=null){t.priced++;t.revenue=(t.revenue??0n)+n*BigInt(r.price);}
 if(r.price!=null&&r.cost!=null){t.complete++;t.margin=(t.margin??0n)+n*BigInt(r.price-r.cost);t.coveredRevenue+=n*BigInt(r.price);}
}
function serialize(t,admin){
 const result={confirmed:t.confirmed,cancelled:t.cancelled,units:String(t.units),priced:t.priced,revenue:t.revenue===null?null:String(t.revenue)};
 if(admin){result.complete=t.complete;result.margin=t.margin===null?null:String(t.margin);result.coveredRevenue=String(t.coveredRevenue);}
 return result;
}
function salesReport(rows,f,admin){
 const total=totals(),months=new Map(),models=new Map();
 for(let m=f.from.slice(0,7);m<=f.to.slice(0,7);){
  months.set(m,totals());const [y,k]=m.split('-').map(Number);m=k===12?String(y+1)+'-01':String(y)+'-'+String(k+1).padStart(2,'0');
 }
 for(const r of rows){
  if(!models.has(r.model))models.set(r.model,totals());
  add(total,r);add(months.get(r.day.slice(0,7)),r);add(models.get(r.model),r);
 }
 const grouped=[...models].sort((a,b)=>a[1].units===b[1].units?a[0].localeCompare(b[0]):a[1].units>b[1].units?-1:1);
 const summary=serialize(total,admin);
 const detail=rows.map(r=>({day:r.day,model:r.model,status:labels[r.status],units:r.units,price:r.price==null?null:String(r.price),amount:r.price==null?null:String(BigInt(r.units)*BigInt(r.price)),...(admin?{cost:r.cost==null?null:String(r.cost)}:{})}));
 return {summary,months:[...months].map(([key,t])=>({key,...serialize(t,admin)})),models:grouped.map(([key,t])=>({key,...serialize(t,admin)})),detail};
}
function movementReport(rows){
 let incoming=0n,outgoing=0n,baselines=0;const detail=rows.map(r=>{
  const delta=BigInt(r.after)-BigInt(r.before);if(r.kind==='baseline')baselines++;else if(delta>0n)incoming+=delta;else outgoing-=delta;
  return {day:r.day,model:r.model,kind:labels[r.kind],before:r.before,after:r.after,delta:String(delta),reason:r.reason};
 });
 return {summary:{records:rows.length,incoming:String(incoming),outgoing:String(outgoing),baselines},detail};
}
async function report(user,q,now){
 if(!validId(user?.id))throw new BusinessError(403,'Usuario inválido.');
 const f=filters(q,now),admin=roleOf(user)==='admin';
 if(f.type==='movements'&&!can(user,'inventory:write'))throw new BusinessError(403,'No tienes permiso para consultar movimientos.');
 const rows=await (f.type==='sales'?repo.sales(user.id,f):repo.movements(f));
 if(rows.length>MAX_ROWS)throw new BusinessError(400,'Más de 5,000 registros. Reduce el periodo o filtra por modelo.');
 const data=f.type==='sales'?salesReport(rows,f,admin):movementReport(rows);
 return {filters:f,admin,...data,count:rows.length};
}
// Cada tabla contiene celdas de texto; se conservan centavos exactos e identificadores.
function tables(r){
 const meta=[['Reporte',r.filters.type==='sales'?'Ventas propias':'Movimientos compartidos'],['Desde',r.filters.from],['Hasta',r.filters.to],['Modelo',r.filters.model||'Todos'],['Estado',r.filters.status],['Zona horaria','America/Mexico_City'],['Registros',String(r.count)]];
 if(r.filters.type==='movements')return [{name:'Resumen',rows:[...meta,['Entradas',r.summary.incoming],['Salidas',r.summary.outgoing],['Saldos migración',String(r.summary.baselines)]]},{name:'Movimientos',rows:[['Fecha','Modelo','Tipo','Antes','Después','Cambio','Motivo'],...r.detail.map(x=>[x.day,x.model,x.kind,x.before,x.after,x.delta,x.reason])]}];
 const h=['Grupo','Confirmadas','Canceladas','Unidades confirmadas','Ventas con precio','Ingreso registrado MXN',...(r.admin?['Ventas con costo y precio','Utilidad bruta estimada MXN']:[])];
 const line=(key,t)=>[key,String(t.confirmed),String(t.cancelled),t.units,String(t.priced),money(t.revenue),...(r.admin?[String(t.complete),money(t.margin)]:[])];
 return [{name:'Resumen',rows:[...meta,['Importes parciales; no equivalen a cobro ni factura'],h,line('Total',r.summary)]},{name:'Mensual',rows:[h,...r.months.map(x=>line(x.key,x))]},{name:'Por modelo',rows:[h,...r.models.map(x=>line(x.key,x))]},{name:'Ventas',rows:[['Fecha','Modelo','Estado','Unidades','Precio unitario MXN','Importe MXN',...(r.admin?['Costo unitario estimado MXN']:[])],...r.detail.map(x=>[x.day,x.model,x.status,x.units,money(x.price),money(x.amount),...(r.admin?[money(x.cost)]:[])])]}];
}
module.exports={report,tables,salesReport,movementReport,MAX_ROWS};
