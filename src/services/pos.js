const repo=require('../repositories/pos');
const {newId}=require('../repositories/common');
const {can}=require('../permissions');
const {validId}=require('../validators/identity');
const {id,quantity}=require('../validators/quantity');
const {BusinessError}=require('../errors/business-error');
const {calculate}=require('./pos-promotion-quote');
const advancedQuote=require('./pos-quantity-quote');
const LIMIT=40;
function authorize(user){if(!can(user,'sales:write')||!validId(user.id))throw new BusinessError(403,'Sin permiso para operar el punto de venta.');}
function normalizeSearch(raw=''){if(typeof raw!=='string'||raw.length>100)throw new BusinessError(400,'Búsqueda inválida.');return raw.trim();}
function cartOf(user,saved){
 authorize(user);
 if(saved?.owner!==user.id||!Array.isArray(saved.lines)||saved.lines.length>LIMIT)return [];
 const unique=new Set();
 return saved.lines.every(l=>validId(l?.id)&&Number.isSafeInteger(l.qty)&&l.qty>0&&!unique.has(l.id)&&unique.add(l.id))?saved.lines.map(l=>({id:l.id,qty:l.qty})):[];
}
function issue(row,qty){
 if(!row?.eligible)return 'Producto no disponible para POS; retira la partida.';
 if(row.priceCents===null)return 'Sin precio registrado.';
 if(qty>row.available)return 'La cantidad supera el inventario disponible.';
 return '';
}
async function view(user,saved,raw,deps=repo){
 const q=normalizeSearch(raw),lines=cartOf(user,saved),snapshot=await deps.read(q,lines.map(l=>l.id),user.id);
 const byId=new Map(snapshot.cart.map(r=>[r.id,r])),qtyById=new Map(lines.map(l=>[l.id,l.qty]));
 let total=0n,units=0n,blocked=0;
 const items=lines.map(l=>{
  const row=byId.get(l.id),error=issue(row,l.qty),subtotal=row?.priceCents!=null?BigInt(row.priceCents)*BigInt(l.qty):null;
  units+=BigInt(l.qty);if(error)blocked++;if(subtotal!==null)total+=subtotal;
  return {...row,id:l.id,code:row?.code??'Producto no disponible',qty:l.qty,error,subtotal};
 });
 const results=snapshot.results.map(r=>({...r,remaining:Math.max(0,r.available-(qtyById.get(r.id)??0)),error:issue(r,1)}));
 const promotionsEnabled=Array.isArray(snapshot.promotions);
 const advanced=snapshot.advanced===true;
 const promotionQuote=promotionsEnabled&&!blocked?(advanced?advancedQuote.calculate:calculate)(items,snapshot.promotions,snapshot.quotedAt):null;
 return {q,items,results,more:snapshot.more,total,units,blocked,limit:LIMIT,promotionsEnabled,advanced,cashRequired:snapshot.cashRequired===true,cashSession:snapshot.cashSession??null,promotionQuote};
}
async function mutate(user,saved,{action,stockId,amount},deps=repo){
 const lines=cartOf(user,saved);
 if(action==='clear')return {owner:user.id,cartId:newId(),lines:[]};
 if(!['add','set'].includes(action))throw new BusinessError(400,'Acción inválida.');
 id(stockId);const requested=quantity(amount,action==='set');
 const current=lines.find(l=>l.id===stockId);
 if(action==='set'&&!current)throw new BusinessError(409,'La partida ya no está en el carrito.');
 const qty=action==='add'?(current?.qty??0)+requested:requested;
 if(!Number.isSafeInteger(qty))throw new BusinessError(400,'Cantidad inválida.');
 if(qty===0)return {owner:user.id,cartId:newId(),lines:lines.filter(l=>l.id!==stockId)};
 if(!current&&lines.length>=LIMIT)throw new BusinessError(409,'El carrito admite hasta 40 partidas.');
 const snapshot=await deps.read('',[stockId]),error=issue(snapshot.cart.find(r=>r.id===stockId),qty);
 if(error)throw new BusinessError(409,error);
 return {owner:user.id,cartId:newId(),lines:[...lines.filter(l=>l.id!==stockId),{id:stockId,qty}]};
}
async function scan(user,saved,raw,deps=repo){
 authorize(user);
 if(typeof raw!=='string'||raw.length>100||/[\u0000-\u001f\u007f]/.test(raw)||!raw.trim())throw new BusinessError(400,'Ingresa un código de barras o SKU válido.');
 const code=raw.trim(),matches=await deps.resolveScan(code);
 if(!matches.length)throw new BusinessError(404,'Código no encontrado. Revisa el catálogo o usa el buscador.');
 if(matches.length!==1)throw new BusinessError(409,'Código ambiguo: coincide con más de un producto. Usa el buscador y revisa el catálogo.');
 const match=matches[0];
 if(match.archived)throw new BusinessError(409,'El producto está archivado.');
 if(match.requiresVariant)throw new BusinessError(409,'Escanea el código de una variante o selecciona su SKU.');
 if(!match.stockId)throw new BusinessError(409,'No hay inventario vinculado al código.');
 const cart=await mutate(user,saved,{action:'add',stockId:match.stockId,amount:'1'},deps);
 return {cart,code:match.code,qty:cart.lines.find(l=>l.id===match.stockId).qty};
}
module.exports={view,mutate,cartOf,normalizeSearch,authorize,scan};
