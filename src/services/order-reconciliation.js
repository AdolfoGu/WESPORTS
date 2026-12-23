const repo=require('../repositories/order-reconciliation');
const {can}=require('../permissions');
const {validId}=require('../validators/identity');
const {BusinessError}=require('../errors/business-error');
const sum=(rows,key)=>rows.reduce((n,r)=>n+BigInt(r[key]),0n);
const normalized=s=>typeof s==='string'?s.trim().toLowerCase():'';
// No equivalencias de tallas (CH/S, MD/M) ni inferencia de color por descripción.
// Un candidato verificable exige SKU exacto, talla explícita y una única partida.
function classify(stock,items){
 const candidates=items.filter(i=>i.code===stock.code||i.code===stock.model||i.code===stock.sku);
 const result={stockId:stock.stockId,code:stock.code,quantity:stock.quantity,candidateIds:candidates.map(i=>i.id)};
 if(!candidates.length)return {...result,status:'no_item'};
 if(!stock.variantId||!stock.sku||!normalized(stock.size)||stock.code!==stock.sku)return {...result,status:'unverified_variant'};
 const exact=candidates.filter(i=>i.code===stock.sku&&normalized(i.size)===normalized(stock.size));
 if(!exact.length)return {...result,status:'unverified_variant'};
 if(exact.length!==1)return {...result,status:'ambiguous'};
 const item=exact[0];
 if(BigInt(stock.quantity)>BigInt(item.requested))return {...result,status:'excess',itemId:item.id};
 return {...result,status:'candidate',itemId:item.id};
}
function analyze(data){
 const reservations=data.reservations.map(r=>classify(r,data.items));
 // Si varias reservas apuntan a la misma partida, ninguna se considera candidata.
 const hits=new Map();
 for(const r of reservations)if(r.itemId)hits.set(r.itemId,(hits.get(r.itemId)||0)+1);
 for(const r of reservations)if(r.itemId&&hits.get(r.itemId)>1){r.status='ambiguous';delete r.itemId;}
 const requested=sum(data.items,'requested'),held=sum(reservations,'quantity');
 const counts={candidate:0,no_item:0,unverified_variant:0,ambiguous:0,excess:0};
 for(const r of reservations)counts[r.status]++;
 return {orderId:data.orderId,requested:String(requested),held:String(held),allocated:'0',unassigned:String(held),pending:String(requested),counts,reservations};
}
async function diagnose(user,orderId,deps=repo){
 if(!validId(user?.id)||!can(user,'orders:write'))throw new BusinessError(403,'Sin permiso para conciliar pedidos.');
 if(!validId(orderId))throw new BusinessError(400,'Pedido inválido.');
 return analyze(await deps.read(orderId,user.id));
}
module.exports={diagnose,analyze,classify};
