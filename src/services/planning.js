const repo=require('../repositories/planning');
const {planningQuery}=require('../validators/planning');
const {model}=require('./assistant');
const {localDay}=require('./dashboard');
const {can,roleOf}=require('../permissions');
const {validId}=require('../validators/identity');
const {BusinessError}=require('../errors/business-error');
const max=(a,b)=>a>b?a:b;
const gap=(target,current)=>max(target-current,0n);
const ceil=(n,d)=>(n+d-1n)/d;
const sum=a=>a.reduce((n,v)=>n+BigInt(v),0n);
function calculate(record,f,includeDemand){
 const available=BigInt(record.available),minimum=BigInt(record.minimum);
 const threshold=available===0n?max(minimum,1n):minimum;
 const minimumGap=gap(threshold,available);
 const status=available===0n?'empty':available<=minimum?'low':'normal';
 const result={id:record.id,code:record.code,model:record.model,description:record.description,physical:record.physical,reserved:record.reserved,available:record.available,minimum:record.minimum,status,minimumGap:String(minimumGap),suggested:String(minimumGap),forecast:null};
 // Almacén puede planear por mínimos, pero no acceder a ventas de otros usuarios.
 if(!includeDemand)return {...result,method:'minimum',reason:'Pronóstico global reservado a administración.'};
 const raw=record.series;
 if(!Array.isArray(raw)||raw.length!==90)throw Error('Serie de planificación incompleta');
 const observed30=String(sum(raw.slice(-30))),forecast=model(raw);
 if(!forecast.available)return {...result,method:'minimum',reason:forecast.reason,observed30};
 const window=BigInt(forecast.window),units=sum(raw.slice(-forecast.window));
 const lead=ceil(units*BigInt(f.lead),window),buffer=ceil(units*BigInt(f.buffer),window);
 const target=max(threshold,lead+buffer);
 // Días de cobertura redondeados hacia abajo a una decimal. Cero demanda no es infinito.
 const tenths=units===0n?null:available*window*10n/units;
 const coverage=tenths===null?null:String(tenths/10n)+'.'+String(tenths%10n);
 return {...result,observed30,method:'forecast',suggested:String(gap(target,available)),forecast:{...forecast,lead:String(lead),buffer:String(buffer),target:String(target),coverage}};
}
async function plan(user,q,now=new Date(),deps=repo){
 if(!validId(user?.id)||!can(user,'inventory:write'))throw new BusinessError(403,'No tienes permiso para consultar planificación.');
 const f=planningQuery(q),includeDemand=roleOf(user)==='admin',today=localDay(now),data=await deps.read(f,today,includeDemand);
 return {filters:{...f,page:data.page},today,includeDemand,total:data.total,pages:data.pages,page:data.page,size:data.size,records:data.records.map(r=>calculate(r,f,includeDemand))};
}
function tables(r){
 const f=r.filters;
 const meta=[['Planificación de inventario'],['Fecha de consulta',r.today],['Alcance',f.scope==='all'?'Todos los activos':'Agotados y bajo mínimo'],['Búsqueda',f.q||'Todas'],['Registros',String(r.total)],['Método',r.includeDemand?'Ventas globales agregadas y mínimos':'Sólo mínimos'],...(r.includeDemand?[['Plazo (días)',String(f.lead)],['Protección (días)',String(f.buffer)]]:[]),['Sugerencias orientativas, sin compras automáticas']];
 const header=['Modelo / SKU','Modelo','Descripción','Físicas','Reservadas','Disponibles','Mínimo','Déficit al mínimo',...(r.includeDemand?['Ventas 30 días','Pronóstico 7 días','Cobertura días','Demanda plazo','Protección','Meta']:[]),'Reposición sugerida','Prioridad de stock','Método','Observación'];
 const lines=r.records.map(x=>[x.code,x.model,x.description,x.physical,x.reserved,x.available,x.minimum,x.minimumGap,...(r.includeDemand?[x.observed30??'',x.forecast?.units??'',x.forecast?.coverage??'',x.forecast?.lead??'',x.forecast?.buffer??'',x.forecast?.target??'']:[]),x.suggested,x.status==='empty'?'Sin disponibilidad':x.status==='low'?'Stock bajo':'Sobre mínimo',x.method==='forecast'?'Pronóstico':'Mínimo',x.reason??'']);
 return [{name:'Escenario',rows:meta},{name:'Abastecimiento',rows:[header,...lines]}];
}
module.exports={plan,calculate,tables};
