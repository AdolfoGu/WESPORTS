'use strict';
const cash=require('../services/pos-cash'),{money}=require('../validators/money'),{newId}=require('../repositories/common'),{success}=require('../utils/http');
const base='/pos/caja';
async function page(req,res){
 const ready=await cash.available(req.user);
 const report=ready?await cash.status(req.user):null;
 const history=ready?await cash.history(req.user):[];
 res.render('pos-cash',{ready,report,history,money,requestId:newId()});
}
async function open(req,res){await cash.open(req.user,req.body.opening);success(req,res,base,'Caja abierta.');}
async function move(req,res){await cash.move(req.user,{sessionId:req.body.sessionId,requestId:req.body.requestId,kind:req.body.kind,value:req.body.value,motive:req.body.motive});success(req,res,base,'Movimiento registrado.');}
async function close(req,res){await cash.close(req.user,{sessionId:req.body.sessionId,counted:req.body.counted,motive:req.body.motive});success(req,res,base,'Corte de caja registrado.');}
module.exports={page,open,move,close};
