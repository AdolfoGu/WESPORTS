const passport=require('passport'),Strategy=require('passport-local').Strategy;
const {user}=require('../repositories'),{validEmail}=require('../security');
const dummyHash=require('bcryptjs').hashSync(require('crypto').randomBytes(32).toString('hex'),10);
const {createHmac}=require('node:crypto');
function version(hash) {
 return createHmac('sha256',process.env.SESSION_SECRET).update('credential-version:'+hash).digest('hex');
}
passport.serializeUser((u,done)=>done(null,{id:u.id,version:u.credentialVersion}));
passport.deserializeUser(async(session,done)=>{
 try {
  if (!session || typeof session.id!=='string') return done(null,false);
  const account=await user.authById(session.id);
  if (!account || version(account.password_hash)!==session.version) return done(null,false);
  delete account.password_hash;
  return done(null,account);
 } catch(e){done(e);}
});
passport.use('local-signin',new Strategy({usernameField:'email',passwordField:'password',passReqToCallback:true},async(req,email,password,done)=>{
 try{
 const u=validEmail(email)&&typeof password==='string'&&Buffer.byteLength(password)<=72?await user.authByEmail(email.trim().toLowerCase()):null;
 const valid=typeof password==='string'&&Buffer.byteLength(password)<=72;
 const matches=await user.verify(valid?password:'invalid',u?u.password_hash:dummyHash);
 if(!u||!valid||!matches)return done(null,false);
 u.credentialVersion=version(u.password_hash);delete u.password_hash;return done(null,u);
 }catch(e){done(e);}
}));
