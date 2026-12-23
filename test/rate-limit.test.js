const test=require('node:test'),assert=require('node:assert/strict'),{randomBytes}=require('crypto');
const {RateLimiter,policies,ip,account}=require('../src/rate-limit');
const {CSP}=require('../src/security-headers');
const enabled=process.env.WESPORTS_PG_TEST==='1';
test('identidades normalizadas, IP directa y política CSP sin scripts inline',()=>{
 assert.equal(ip({socket:{remoteAddress:'127.0.0.1'},headers:{'x-forwarded-for':'1.2.3.4'}}),'127.0.0.1');
 assert.equal(account({body:{email:' A@Example.test '}}),'a@example.test');
 assert.equal(account({body:{email:{}}}),'invalid');
 assert.match(CSP,/script-src 'self';/);assert.match(CSP,/script-src-attr 'none'/);
 assert.match(CSP,/frame-ancestors 'none'/);assert.doesNotMatch(CSP,/script-src[^;]*unsafe-inline/);
});
test('contador SQL compartido, concurrente, sin PII, expiración y limpieza',{skip:!enabled,timeout:60000},async t=>{
 const db=await require('./helpers/postgres').setup(t);
 const secret=randomBytes(48).toString('hex'),a=new RateLimiter({secret}),b=new RateLimiter({secret});
 const identity='ci@example.test';
 const results=await Promise.all(Array.from({length:15},(_,i)=>(i%2?a:b).take('loginAccount',identity)));
 assert.equal(results.filter(r=>r.allowed).length,policies.loginAccount.limit);
 assert.equal(results.filter(r=>!r.allowed).length,5);
 assert.ok(results.every(r=>r.retry>0&&r.retry<=900));
 const stored=(await db.query('SELECT * FROM rate_limits')).rows;
 assert.equal(stored.length,1);assert.equal(stored[0].hits,11);assert.match(stored[0].bucket,/^[a-f0-9]{64}$/);
 assert.ok(!JSON.stringify(stored).includes(identity));
 await db.query('UPDATE rate_limits SET expires_at=now()-interval \'1 second\'');
 assert.equal((await b.take('loginAccount',identity)).remaining,9);
 await db.query('UPDATE rate_limits SET expires_at=now()-interval \'1 second\'');
 assert.equal(await a.prune(),1);
});
test('limiter falla cerrado cuando no hay base de datos',async()=>{
 const limiter=new RateLimiter({secret:randomBytes(48).toString('hex'),database:{query:async()=>{throw Error('offline');}}});
 await new Promise((resolve,reject)=>{
  const res={status(n){assert.equal(n,503);return this;},send(){resolve();}};
  limiter.middleware('global',()=> 'test')({},res,()=>reject(Error('No debe permitir')));
 });
});
