'use strict';
const service=require('../services/pos-promotion-admin');
const quantity=require('../services/pos-quantity-rule-admin');
const form=require('../services/pos-promotion-form');
const {BusinessError}=require('../errors/business-error');
const {success,missing}=require('../utils/http');
const base='/pos/promociones';
async function page(req,res){
 const advanced=await quantity.available(req.user);
 const ready=advanced||await service.available(req.user);
 const filter=req.query.state??'all';
 if(typeof filter!=='string'||!['all',...Object.keys(form.stateNames)].includes(filter))throw new BusinessError(400,'Filtro inválido.');
 const kind=req.query.kind??'all';
 if(typeof kind!=='string'||!['all',...Object.keys(form.kindNames)].includes(kind))throw new BusinessError(400,'Tipo inválido.');
 const rules=ready?await (advanced?quantity:service).list(req.user):[],now=Date.now();
 const counts={all:rules.length,active:0,scheduled:0,expired:0,inactive:0};
 const records=rules.map(r=>{const state=form.state(r,now);counts[state]++;return {...r,state};});
 res.render('pos-promotions',{ready,advanced,filter,kind,counts,records:records.filter(r=>(filter==='all'||r.state===filter)&&(kind==='all'||(r.kind??'percent')===kind)),form});
}
async function editor(req,res){
 const advanced=await quantity.available(req.user);
 const ready=advanced||await service.available(req.user),id=req.params.id??null;
 if(id&&!ready)return missing(res);
 const revisions=id?await (advanced?quantity:service).history(req.user,id):[];
 if(id&&!revisions.length)return missing(res);
 const now=Date.now(),rule=revisions[0]??{id:null,revision:0,name:'',scope:'all',target:null,bps:1000,priority:0,enabled:false,startsAt:now,endsAt:now+86400000};
 const q=req.query.q??'';
 if(typeof q!=='string'||q.length>100)throw new BusinessError(400,'Búsqueda inválida.');
 const selected=rule.scope==='all'?'all':rule.scope+':'+rule.target;
 const options=ready?await service.options(req.user,q,selected):[];
 res.render('pos-promotion-editor',{ready,advanced,rule,revisions,q,selected,options,form,action:id?base+'/'+id:base});
}
async function save(req,res){
 const advanced=await quantity.available(req.user);
 const ready=advanced||await service.available(req.user);
 if(!ready)throw new BusinessError(409,'Promociones aún no habilitadas. No se guardaron cambios.');
 const input=form.parseTyped(req.body);
 if(!advanced&&input.rule.kind!=='percent')throw new BusinessError(409,'Las promociones por cantidad requieren el esquema 18. No se guardaron cambios.');
 const result=await (advanced?quantity:service).save(req.user,{id:req.params.id??null,...input});
 success(req,res,base+'/'+result.id,'Promoción guardada. Revisión '+result.revision+'.'+(advanced?' Regla disponible según su vigencia.':''));
}
module.exports={page,editor,save};
