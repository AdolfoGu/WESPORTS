const pos=require('../services/pos');
const credit=require('../services/pos-credit');
const {can}=require('../permissions');
const {money}=require('../validators/money');
const {newId}=require('../repositories/common');
const {validId}=require('../validators/identity');
const {signQuote,checkout}=require('../services/pos-checkout');
const {success}=require('../utils/http');
const {BusinessError}=require('../errors/business-error');
const receipts=require('../repositories/pos-receipts');
const {MAX}=require('../services/pos-payments');
const {missing}=require('../utils/http');
async function page(req,res){
 const lines=pos.cartOf(req.user,req.session.posCart);
 if(lines.length&&!validId(req.session.posCart?.cartId))req.session.posCart={owner:req.user.id,cartId:newId(),lines};
 const report=await pos.view(req.user,req.session.posCart,req.query.q);
 report.creditEnabled=can(req.user,'pos:credit')&&await credit.available(req.user);
 report.customers=report.creditEnabled?(await credit.list(req.user)).filter(c=>c.enabled):[];
 report.quote=signQuote(req.user,req.session.posCart,report);
 report.overLimit=report.total>BigInt(MAX);
 report.scanNotice=req.session.posScanNotice??null;
 if(req.session.posScanNotice)delete req.session.posScanNotice;
 res.render('pos',{report,money});
}
async function change(req,res,action,stockId){
 const q=pos.normalizeSearch(req.body.q);
 req.session.posCart=await pos.mutate(req.user,req.session.posCart,{action,stockId,amount:req.body.amount});
 await new Promise((resolve,reject)=>req.session.save(e=>e?reject(e):resolve()));
 res.redirect('/pos'+(q?'?q='+encodeURIComponent(q):''));
}
async function confirm(req,res){
 const result=await checkout(req.user,req.session.posCart,req.body.quote,{cash:req.body.cash,card:req.body.card,transfer:req.body.transfer,discountPercent:req.body.discountPercent,discountReason:req.body.discountReason,credit:req.body.credit,customerId:req.body.customerId});
 if(req.session.posCart?.cartId===result.cartId)req.session.posCart={owner:req.user.id,cartId:newId(),lines:[]};
 success(req,res,'/pos/operaciones/'+result.cartId,result.repeated?'Venta ya registrada. No se descontó inventario nuevamente.':'Venta POS registrada: '+result.count+' partidas · '+money(result.total)+'. Pago declarado registrado.');
}
async function scan(req,res){
 const q=pos.normalizeSearch(req.body.q);
 try{
  const result=await pos.scan(req.user,req.session.posCart,req.body.code);
  req.session.posCart=result.cart;
  req.session.posScanNotice={ok:true,message:'Agregado: '+result.code+' · Cantidad en carrito: '+result.qty};
 }catch(e){
  if(!(e instanceof BusinessError))throw e;
  req.session.posScanNotice={ok:false,message:e.message};
 }
 await new Promise((resolve,reject)=>req.session.save(e=>e?reject(e):resolve()));
 res.redirect('/pos'+(q?'?q='+encodeURIComponent(q):''));
}
async function receipt(req,res){
 const operation=await receipts.detail(req.params.id,req.user.id);
 if(!operation)return missing(res);
 const drawer=operation.refundEnabled&&!operation.refund?await require('../services/pos-cash').status(req.user):null;
 res.render('pos-receipt',{operation,money,refundSession:drawer?.session?.id??null,refundRequestId:newId()});
}
const promotions=require('./pos-promotions');
const cash=require('./pos-cash');
const refunds=require('./pos-refunds');
const customers=require('./pos-credit');
module.exports={customersPage:customers.page,customerEditor:customers.editor,customerSave:customers.save,customerPay:customers.pay,refundFull:refunds.full,cashPage:cash.page,cashOpen:cash.open,cashMove:cash.move,cashClose:cash.close,promotionsPage:promotions.page,promotionsEditor:promotions.editor,promotionsSave:promotions.save,page,confirm,scan,receipt,add:(req,res)=>change(req,res,'add',req.body.stockId),set:(req,res)=>change(req,res,'set',req.params.id),clear:(req,res)=>change(req,res,'clear')};
