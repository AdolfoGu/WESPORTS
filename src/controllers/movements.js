const {recent,kardex}=require('../repositories/movements');
const {kardexQuery,kardexHref}=require('../validators/kardex-query');
const list=async(req,res)=>{
 if(!Object.hasOwn(req.query,'registro'))return res.render('movimientos',{movements:await recent()});
 const filters=kardexQuery(req.query),report=await kardex(filters);
 if(!report)return res.sendStatus(404);
 filters.page=report.page;
 return res.render('kardex',{report,filters,kardexHref});
};
module.exports={list};
