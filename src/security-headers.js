const CSP=[
 "default-src 'self'","script-src 'self'","script-src-attr 'none'",
 "style-src 'self'",
 "font-src 'self'","img-src 'self' data:",
 "connect-src 'self'","object-src 'none'","base-uri 'none'","frame-ancestors 'none'","form-action 'self'"
].join('; ');
function headers(req,res,next){
 res.set({'Content-Security-Policy':CSP,'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Cross-Origin-Opener-Policy':'same-origin','Cache-Control':'no-store'});
 if(req.secure)res.set('Strict-Transport-Security','max-age=31536000');
 next();
}
module.exports={headers,CSP};
