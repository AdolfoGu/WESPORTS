const repo=require('../repositories/assistant');
const {input}=require('../validators/assistant');
const {localDay}=require('./dashboard');
const db=require('../database');
const dashboard=require('../repositories/dashboard');
const overview=(owner,days,now)=>db.transaction(async c=>{await c.query('SET TRANSACTION READ ONLY');await c.query("SET LOCAL statement_timeout = '5000ms'");return dashboard.summary(owner,Number(days),localDay(now),c);});
const {validId}=require('../validators/identity');
const {BusinessError}=require('../errors/business-error');
const {roleOf}=require('../permissions');
const sum=a=>a.reduce((n,v)=>n+v,0n);
const abs=n=>n<0n?-n:n;
const ceil=(n,d)=>(n+d-1n)/d;
function model(raw){
 const s=raw.map(BigInt),first=s.findIndex(v=>v>0n),active=s.filter(v=>v>0n).length;
 // Ventanas completas: 28 días de entrenamiento + 14 de validación
 // después de la primera actividad observada; no se inventa historia previa.
 if(first<0||s.length-first<42||active<6)return {available:false,active,reason:'Historial insuficiente: 42 días desde la primera venta observada y 6 días activos como mínimo.'};
 const candidates=[7,28].map(w=>{
  let err=0n;
  for(let i=s.length-14;i<s.length;i++)err+=abs(sum(s.slice(i-w,i))*BigInt(28/w)-s[i]*28n);
  return {w,err};
 }).sort((a,b)=>a.err===b.err?b.w-a.w:a.err<b.err?-1:1);
 const best=candidates[0],total=ceil(sum(s.slice(-best.w))*7n,BigInt(best.w)),mae100=best.err*100n/(14n*28n);
 return {available:true,active,window:best.w,units:total.toString(),mae:(mae100/100n).toString()+'.'+String(mae100%100n).padStart(2,'0')};
}
function trend(raw){
 const s=raw.map(BigInt),recent=sum(s.slice(-7)),previous=sum(s.slice(-14,-7)),baseline=sum(s.slice(-35,-7));
 const difference=recent-previous;
 // Desviación de la semana reciente frente a media de cuatro semanas previas.
 // Sólo señal para revisar; no prueba fraude ni causalidad.
 const first=s.findIndex(v=>v>0n),enough=first>=0&&s.length-first>=35;
 let anomaly=enough?'none':'insufficient';
 if(enough&&baseline>=20n&&recent*4n>=baseline*2n&&recent*4n-baseline>=20n)anomaly='high';
 if(enough&&baseline>=20n&&recent*8n<=baseline&&baseline-recent*4n>=20n)anomaly='low';
 return {recent:String(recent),previous:String(previous),difference:String(difference),baselineNumerator:String(baseline),anomaly};
}
function stock(rows){
 return rows.map(r=>{
  const f=model(r.series),current=BigInt(r.units),minimum=BigInt(r.min);
  // Sólo elevar al mínimo configurado: demanda personal no representa demanda global.
  const target=minimum>0n?minimum:1n;
  return {code:r.code,units:r.units,min:r.min,forecast:f,minimumGap:(target>current?target-current:0n).toString(),status:current===0n?'Agotado':'Stock bajo'};
 });
}
async function answer(user,q,now=new Date(),deps={read:repo.read,overview}){
 if(!validId(user?.id))throw new BusinessError(403,'Usuario inválido.');
 const request=input(q),topic=request.topic;
 if(topic==='unsupported')return {topic,question:request.question,unsupported:true};
 if(topic==='finance'||topic==='summary'){
  const r=await deps.overview(user.id,'30',now);
  // Proyección explícita de campos autorizados, nunca entregar objeto dashboard completo.
  const finance={revenue:r.finance.revenue,priced:r.finance.priced,...(roleOf(user)==='admin'?{margin:r.finance.margin,complete:r.finance.complete}:{})};
  return {topic,question:request.question,from:r.from,to:r.to,sales:r.sales,finance,orders:{total:r.orders.total},inventory:r.inventory};
 }
 const data=await deps.read(user.id,localDay(now));
 const raw=data.series.map(x=>x.units),result={topic,question:request.question,from:data.from,to:data.to};
 if(topic==='stock')return {...result,stock:stock(data.stock),alertCount:data.alertCount};
 if(topic==='forecast')return {...result,forecast:model(raw)};
 return {...result,trend:trend(raw)};
}
module.exports={answer,model,trend,stock};
