const {createHmac}=require('node:crypto');
const db=require('./database');
const {loginError}=require('./utils/login-error');
const {asyncRoute,validEmail}=require('./security');
const policies=Object.freeze({
 global:{limit:600,seconds:300},loginIp:{limit:30,seconds:900},loginAccount:{limit:10,seconds:900},
 signup:{limit:5,seconds:3600},profile:{limit:10,seconds:900},upload:{limit:20,seconds:900},write:{limit:120,seconds:300},assistant:{limit:20,seconds:300}
});
class RateLimiter{
 constructor({database=db,secret=process.env.SESSION_SECRET}={}){
  if(!secret||Buffer.byteLength(secret)<32)throw Error('SESSION_SECRET requerido para limitación');
  this.db=database;this.secret=secret;
 }
 key(scope,identity){return createHmac('sha256',this.secret).update('wesports-rate-v1\0'+scope+'\0'+identity).digest('hex');}
 async take(scope,identity){
  const p=policies[scope];if(!p)throw Error('Política desconocida');
  const result=await this.db.query(
   'INSERT INTO rate_limits(bucket,hits,expires_at) VALUES($1,1,now()+$2::integer*interval \'1 second\') ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN rate_limits.expires_at<=now() THEN 1 ELSE LEAST(rate_limits.hits+1,$3::integer+1) END,expires_at=CASE WHEN rate_limits.expires_at<=now() THEN EXCLUDED.expires_at ELSE rate_limits.expires_at END RETURNING hits, GREATEST(1,CEIL(EXTRACT(epoch FROM expires_at-now())))::integer AS retry',
   [this.key(scope,identity),p.seconds,p.limit]);
  const {hits,retry}=result.rows[0];return {allowed:hits<=p.limit,retry,remaining:Math.max(0,p.limit-hits)};
 }
 middleware(scope,identity){
  return asyncRoute(async(req,res,next)=>{
   let result;
   try{result=await this.take(scope,identity(req));}
   catch(e){console.error('Limitador no disponible:',e.code||e.name);return loginError(req,res,503,'unavailable');}
   if(!result.allowed){res.set('Retry-After',String(result.retry));return loginError(req,res,429,'limit');}
   next();
  });
 }
 async prune(){return (await this.db.query('DELETE FROM rate_limits WHERE bucket IN (SELECT bucket FROM rate_limits WHERE expires_at<=now() ORDER BY expires_at LIMIT 1000 FOR UPDATE SKIP LOCKED)')).rowCount;}
}
const ip=req=>req.ip||req.socket.remoteAddress||'unknown';
const account=req=>validEmail(req.body?.email)?req.body.email.trim().toLowerCase():'invalid';
const actor=req=>req.user?.id||ip(req);
module.exports={RateLimiter,policies,ip,account,actor};
