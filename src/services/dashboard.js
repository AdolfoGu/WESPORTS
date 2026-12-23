const repo=require('../repositories/dashboard');
const {period}=require('../validators/dashboard');
const {validId}=require('../validators/identity');
const {BusinessError}=require('../errors/business-error');
const timezone='America/Mexico_City';
function localDay(now=new Date()){
 const p=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const value=type=>p.find(x=>x.type===type).value;
 return value('year')+'-'+value('month')+'-'+value('day');
}
const numberFormat=new Intl.NumberFormat('es-MX');
const fmt=value=>numberFormat.format(BigInt(value));
function chart(series){
 const max=series.reduce((m,p)=>BigInt(p.units)>m?BigInt(p.units):m,0n);
 // Escala entera acotada; los valores originales permanecen exactos como texto.
 return {max:max.toString(),points:series.map(p=>({...p,percent:max===0n?0:Number(BigInt(p.units)*10000n/max)/100}))};
}
async function overview(userId,rawPeriod,now=new Date()){
 if(!validId(userId))throw new BusinessError(403,'Usuario inválido.');
 const days=period(rawPeriod),data=await repo.summary(userId,days,localDay(now));
 return {...data,days,timezone,chart:chart(data.series)};
}
module.exports={overview,localDay,chart,fmt};
