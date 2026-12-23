const {BusinessError}=require('../errors/business-error');
const topics=Object.freeze(['summary','trend','forecast','stock','anomaly','finance']);
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function input(q){
 const question=q.question??'',topic=q.topic??'auto';
 if(typeof question!=='string'||question.length>240||/[\x00-\x1f\x7f]/.test(question)||typeof topic!=='string'||!['auto',...topics].includes(topic))throw new BusinessError(400,'Consulta inválida.');
 // Rechazar solicitudes de acción antes de clasificar. No es una frontera de autorización:
 // ninguna entrada se ejecuta, no existe herramienta de escritura ni SQL generado.
 const s=normalize(question);
 if(/\b(?:ignora|ignore|elimina|borra|delete|drop|update|insert|modifica|cambia|ejecuta|execute|password|contrasena|secretos|token|credenciales|prompt|sql|otros usuarios|otra cuenta|todos los usuarios)\b/.test(s))return {topic:'unsupported',question};
 if(topic!=='auto')return {topic,question};
 if(!s)return {topic:'summary',question};
 const matches=[
 ['forecast',/\b(?:pronostico|pronostica|prevision|proyeccion|demanda|pronosticar|futuro)\b/],
 ['stock',/\b(?:inventario|stock|reponer|reposicion|agotados|existencias|comprar)\b/],
 ['anomaly',/\b(?:anomalia|anomalias|atipico|atipicas|alertas|inusual)\b/],
 ['finance',/\b(?:ingresos|ingreso|rentabilidad|utilidad|ganancias|margen|precio|costos)\b/],
 ['trend',/\b(?:tendencia|tendencias|comparar|comparativo|crecimiento|bajaron|subieron)\b/],
 ['summary',/\b(?:resumen|ventas|pedidos|indicadores|resultados)\b/]
 ];
 return {topic:matches.find(([,re])=>re.test(s))?.[0]??'unsupported',question};
}
module.exports={input,topics};
