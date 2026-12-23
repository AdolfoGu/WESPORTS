'use strict';
const credit=require('../services/pos-credit'),cash=require('../services/pos-cash'),{money,decimal}=require('../validators/money'),{newId}=require('../repositories/common'),{success}=require('../utils/http');
const base='/pos/clientes';
async function page(req,res){
 const ready=await credit.available(req.user);
 res.render('pos-customers',{ready,customers:ready?await credit.list(req.user):[],money});
}
async function editor(req,res){
 const report=await credit.detail(req.user,req.params.id),drawer=await cash.status(req.user);
 const requests=Object.fromEntries(report.debts.map(d=>[d.id,newId()]));
 res.render('pos-customer',{report,drawer,requests,money,decimal});
}
async function save(req,res){
 const result=await credit.save(req.user,{id:req.params.id??null,revision:req.body.revision,name:req.body.name,phone:req.body.phone,email:req.body.email,limit:req.body.limit,enabled:req.body.enabled});
 success(req,res,base+'/'+result.id,'Cliente guardado.');
}
async function pay(req,res){
 const result=await credit.pay(req.user,{customerId:req.params.id,receiptId:req.body.receiptId,requestId:req.body.requestId,sessionId:req.body.sessionId,value:req.body.value,method:req.body.method});
 success(req,res,base+'/'+req.params.id,result.repeated?'Abono ya registrado.':'Abono registrado.');
}
module.exports={page,editor,save,pay};
