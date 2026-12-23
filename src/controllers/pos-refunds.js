'use strict';
const refunds=require('../services/pos-refunds'),{success}=require('../utils/http');
async function full(req,res){
 const result=await refunds.returnFull(req.user,{receiptId:req.params.id,requestId:req.body.requestId,sessionId:req.body.sessionId,reason:req.body.reason,confirmed:req.body.confirmed});
 success(req,res,'/pos/operaciones/'+req.params.id,result.repeated?'Devolución ya registrada.':'Devolución integral registrada. Inventario restituido.');
}
module.exports={full};
