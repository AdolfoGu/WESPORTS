const {answer}=require('../services/assistant');
const {money}=require('../validators/money');
const list=async(req,res)=>res.render('asistente',{result:null,money});
const ask=async(req,res)=>res.render('asistente',{result:await answer(req.user,req.body),money});
module.exports={list,ask};
