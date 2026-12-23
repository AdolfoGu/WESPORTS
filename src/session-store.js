const session=require('express-session');
const {createHash}=require('node:crypto');
const db=require('./database');
const TTL=8*60*60*1000;
const digest=sid=>createHash('sha256').update(sid).digest('hex');
const callback=(promise,done)=>{promise.then(value=>done(null,value),done);};
class PostgresSessionStore extends session.Store{
 constructor({database=db}={}){super();this.db=database;}
 get(sid,done){
  callback(this.db.query('SELECT data FROM sessions WHERE sid_hash=$1 AND NOT revoked AND expires_at>now()',[digest(sid)]).then(r=>r.rows[0]?.data||null),done);
 }
 set(sid,value,done=()=>{}){
  // No guardar el identificador de sesión en texto plano. El JSON es server-side.
  const task=async()=>{
   const data=JSON.stringify(value);
   if(Buffer.byteLength(data)>30000)throw Error('Sesión demasiado grande');
   const expiry=new Date(value.cookie?.expires||Date.now()+TTL);
   if(!Number.isFinite(expiry.getTime()))throw Error('Caducidad inválida');
   const result=await this.db.query(
    'INSERT INTO sessions(sid_hash,data,expires_at) VALUES($1,$2::jsonb,LEAST($3::timestamptz,now()+interval \'8 hours\')) ON CONFLICT(sid_hash) DO UPDATE SET data=EXCLUDED.data,expires_at=LEAST(sessions.expires_at,EXCLUDED.expires_at) WHERE NOT sessions.revoked AND sessions.expires_at>now()',
    [digest(sid),data,expiry]);
   // Una escritura tardía no resucita una sesión revocada o vencida.
   if(result.rowCount!==1)throw Error('Sesión revocada o vencida');
  };callback(task(),done);
 }
 touch(sid,value,done=()=>{}){
  // Caducidad absoluta: la actividad no amplía las 8 horas.
  done(null);
 }
 destroy(sid,done=()=>{}){
  // Tombstone para impedir resurrección por solicitudes concurrentes.
  callback(this.db.query("INSERT INTO sessions(sid_hash,data,expires_at,revoked) VALUES($1,'{}'::jsonb,now()+interval '8 hours',true) ON CONFLICT(sid_hash) DO UPDATE SET data='{}'::jsonb,revoked=true,expires_at=GREATEST(sessions.expires_at,EXCLUDED.expires_at)",[digest(sid)]).then(()=>undefined),done);
 }
 async prune(){
  const r=await this.db.query('DELETE FROM sessions WHERE sid_hash IN (SELECT sid_hash FROM sessions WHERE expires_at<=now() ORDER BY expires_at LIMIT 1000 FOR UPDATE SKIP LOCKED)');
  return r.rowCount;
 }
}
module.exports={PostgresSessionStore,TTL};
