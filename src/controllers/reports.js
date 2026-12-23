const {report,tables}=require('../services/reports');
const {xlsx,csv}=require('../utils/report-export');
const {money}=require('../validators/money');
const list=async(req,res)=>{
 const r=await report(req.user,req.query),f=r.filters,filename='wesports-'+f.type+'-'+f.from+'-'+f.to;
 const query=new URLSearchParams({type:f.type,from:f.from,to:f.to,status:f.status,model:f.model});
 if(f.format==='xlsx'){res.attachment(filename+'.xlsx').type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(xlsx(tables(r)));return;}
 if(f.format==='csv'){res.attachment(filename+'.csv').type('text/csv; charset=utf-8').send(csv(tables(r).at(-1).rows));return;}
 res.render('reportes',{report:r,query:query.toString(),money,tables:tables(r)});
};
module.exports={list};
