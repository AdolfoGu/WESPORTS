const {overview,fmt}=require('../services/dashboard');
const {money}=require('../validators/money');
const list=async(req,res)=>{
 const report=await overview(req.user.id,req.query.days);
 res.render('resumen',{report,fmt,money});
};
module.exports={list};
