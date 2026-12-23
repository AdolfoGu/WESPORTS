const {createHmac,createHash,timingSafeEqual}=require('node:crypto');
const db=require('../database');
const tx=require('../repositories/stock-transactions');
const repo=require('../repositories/pos');
const receipts=require('../repositories/pos-receipts');
const {discount}=require('./pos-discounts');
const promotions=require('../repositories/pos-promotions');
const promoQuote=require('./pos-promotion-quote');
const advancedQuote=require('./pos-quantity-quote');
const {checkoutV5}=require('./pos-checkout-v5');
const quantity=require('../repositories/pos-quantity-rules');
const {payments,MAX:MAX_TOTAL}=require('./pos-payments');
const movements=require('../repositories/movements');
const {images}=require('../repositories/catalog');
const {lockIdentity}=require('../repositories/product-identity');
const {validId}=require('../validators/identity');
const {BusinessError}=require('../errors/business-error');
const {cartOf,authorize}=require('./pos');
const MAX=Number.MAX_SAFE_INTEGER;
const lowerId=s=>validId(s)&&s===s.toLowerCase();
const conflict=message=>new BusinessError(409,message);
const lineKey=(cartId,stockId)=>createHash('sha256').update('wesports-pos-v1:'+cartId+':'+stockId).digest('hex').slice(0,24);
const mac=payload=>createHmac('sha256',process.env.SESSION_SECRET).update('wesports-pos-quote-v1:'+payload).digest('hex');
const sort=lines=>[...lines].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
function signQuote(user,saved,report){
 authorize(user);
 const lines=cartOf(user,saved);
 if(!lowerId(saved?.cartId)||!lines.length||report.blocked||report.items.length!==lines.length||report.total>BigInt(MAX_TOTAL))return null;
 const advanced=report.advanced===true,enabled=report.promotionsEnabled===true;
 if(report.cashRequired&&!lowerId(report.cashSession))return null;
 const applied=new Map((report.promotionQuote?.lines??[]).map(l=>[l.id,l]));
 if(enabled&&(applied.size!==lines.length||report.items.some(l=>!applied.has(l.id))))return null;
 const quoted=sort(report.items.map(l=>({id:l.id,qty:l.qty,revision:l.revision,price:l.priceCents,...(enabled?(advanced?advancedQuote:promoQuote).evidence(applied.get(l.id)): {})})));
 if(enabled&&quoted.some(l=>!(advanced?advancedQuote.valid(l):promoQuote.validEvidence(l))))return null;
 if(quoted.some(l=>!lowerId(l.id)||!Number.isSafeInteger(l.qty)||l.qty<1||!Number.isSafeInteger(l.revision)||l.revision<0||l.revision>=MAX||!Number.isSafeInteger(l.price)||l.price<0||l.price>999999999))return null;
 if(!sameLines(lines,quoted))return null;
 const payload=Buffer.from(JSON.stringify({v:advanced?5:enabled?4:3,owner:user.id,cartId:saved.cartId,...(report.cashRequired?{cashSession:report.cashSession}:{}),lines:quoted})).toString('base64url');
 return payload+'.'+mac(payload);
}
function sameLines(a,b){return JSON.stringify(sort(a).map(({id,qty})=>({id,qty})))===JSON.stringify(sort(b).map(({id,qty})=>({id,qty})));}
function verifyQuote(user,token){
 authorize(user);
 if(typeof token!=='string'||token.length>40000||!/^([A-Za-z0-9_-]+)\.([0-9a-f]{64})$/.test(token))throw new BusinessError(400,'Confirmación inválida. Recarga el carrito.');
 const [payload,signature]=token.split('.');
 if(!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(mac(payload),'hex')))throw new BusinessError(400,'Confirmación inválida. Recarga el carrito.');
 let q;try{q=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));}catch{throw new BusinessError(400,'Confirmación inválida.');}
 if(![3,4,5].includes(q?.v)||q.owner!==user.id||!lowerId(q.cartId)||(q.cashSession!==undefined&&!lowerId(q.cashSession))||!Array.isArray(q.lines)||!q.lines.length||q.lines.length>40||q.lines.some(l=>!l||!lowerId(l.id)||!Number.isSafeInteger(l.qty)||l.qty<1||!Number.isSafeInteger(l.revision)||l.revision<0||l.revision>=MAX||!Number.isSafeInteger(l.price)||l.price<0||l.price>999999999||(q.v===4&&!promoQuote.validEvidence(l))||(q.v===5&&!advancedQuote.valid(l)))||new Set(q.lines.map(l=>l.id)).size!==q.lines.length)throw new BusinessError(400,'Confirmación inválida.');
 return {...q,lines:sort(q.lines)};
}
async function checkout(user,saved,token,body){
 const q=verifyQuote(user,token);
 if(q.v===5)return checkoutV5(user,saved,q,body,cartOf);
 if(body.customerId||body.credit&&body.credit!=='0'&&body.credit!=='0.00')throw conflict('Crédito no habilitado.');
 const d=discount(user,body);
 const lines=q.lines.map(l=>({...l,...promoQuote.effective(l,d),saleId:lineKey(q.cartId,l.id)}));
 if(new Set(lines.map(l=>l.saleId)).size!==lines.length)throw conflict('Clave de venta no disponible. Recarga el carrito.');
 const total=lines.reduce((n,l)=>n+BigInt(l.qty)*BigInt(l.net),0n),payment=payments(total,body);
 return db.transaction(async c=>{
  const advanced=await quantity.ready(c),enabled=await promotions.ready(c);
  if(advanced)throw conflict('Cambió la versión de cotización. Recarga el carrito.');
  if(enabled!==(q.v===4))throw conflict('Cambió la versión de cotización. Recarga el carrito.');
  // Todas las claves de idempotencia preceden a los bloqueos comerciales.
  for(const saleId of [...new Set([q.cartId,...lines.map(l=>l.saleId)])].sort())await tx.lockRequest(c,saleId);
  const existing=[];
  for(const l of lines)existing.push(await tx.previous(c,l.saleId));
  const prior=await receipts.byId(c,q.cartId);
  if(prior||existing.some(Boolean)){
   if(!existing.every((s,i)=>s&&s.Usuario===user.id&&s.inventoryId===lines[i].id&&s.CantidadV===lines[i].qty&&s.priceCents===lines[i].net&&['confirmed','cancelled'].includes(s.status)))throw conflict('La referencia de venta ya fue utilizada. Revisa el historial.');
   if(!prior||prior.owner!==user.id||prior.discountBps!==d.bps||prior.discountReason!==d.reason||['total','cash','card','transfer','change'].some(k=>prior[k]!==payment[k]))throw conflict('La operación ya fue registrada con otros datos de pago.');
   const linked=await receipts.saleIds(c,q.cartId,enabled);
   if(linked.length!==lines.length||!linked.every(x=>lines.some(l=>l.saleId===x.id&&l.price===x.originalPrice&&(!enabled||promoQuote.same(l,x)))))throw conflict('La operación registrada no coincide con las partidas.');
   return {cartId:q.cartId,total,count:lines.length,repeated:true,payment};
  }
  if(saved?.cartId!==q.cartId||!sameLines(cartOf(user,saved),q.lines))throw conflict('El carrito cambió. Recarga y confirma nuevamente.');
  if(enabled)await promotions.lock(c);
  await lockIdentity(c);
  // Primero todos los productos, luego todos los stocks en orden estable.
  for(const l of lines){
   l.identity=await tx.stockIdentity(c,l.id);
   if(!l.identity)throw conflict('Un producto ya no está disponible. Recarga el carrito.');
   const model=await images.lockForSale(l.identity.codigo,l.identity.variant_id,c);
   if(!model||model.archivedAt)throw conflict('Un producto no está activo. Recarga el carrito.');
  }
  for(const l of lines){
   l.stock=await tx.lockStock(c,l.id);
   const s=l.stock,eligible=await repo.readLocked(c,l.id,enabled);
   l.eligible=eligible;
   if(!s||!eligible?.eligible||s.codigo!==l.identity.codigo||s.variant_id!==l.identity.variant_id||s.stock_revision!==l.revision||s.price_cents!==l.price||s.cantidad-s.reserved_qty<l.qty||s.stock_revision>=MAX)throw conflict('Cambió el precio, identidad o disponibilidad de una partida. Recarga el carrito.');
  }
  const rules=enabled?await promotions.current(c):null;
  const now=new Date();
  if(enabled){
   const current=promoQuote.calculate(lines.map(l=>({...l.eligible,qty:l.qty})),rules,now.getTime());
   const expected=new Map(q.lines.map(l=>[l.id,l]));
   if(current.lines.some(l=>!promoQuote.same(promoQuote.evidence(l),expected.get(l.id))))throw conflict('Cambió una promoción o su vigencia. Recarga el carrito y revisa el nuevo total antes de cobrar.');
  }
  const date=[now.getDate(),now.getMonth()+1,now.getFullYear()].join('/');
  await receipts.insert(c,q.cartId,user.id,now,payment,d);
  for(const l of lines){
   const s=l.stock;
   await movements.context(c,{actor:user.id,kind:'sale',saleId:l.saleId,reason:'Venta POS '+q.cartId});
   await tx.subtract(c,l.id,l.qty);
   await tx.insertSale(c,l.saleId,l.qty,s.codigo,date,user.id,l.id,now,l.net,s.cost_cents,s.product_code,s.variant_size,s.variant_color);
   await receipts.link(c,q.cartId,l.saleId,l.price,enabled?l:null);
  }
  return {cartId:q.cartId,total,count:lines.length,repeated:false,payment};
 });
}
module.exports={signQuote,verifyQuote,checkout,lineKey};
