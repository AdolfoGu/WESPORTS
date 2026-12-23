const validId=x=>typeof x==='string'&&/^[a-f0-9]{24}$/i.test(x);
const validText=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=max;
const validEmail=x=>validText(x,254)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim());
const validPassword=x=>typeof x==='string'&&x.length>=12&&Buffer.byteLength(x,'utf8')<=72;
module.exports={validId,validText,validEmail,validPassword};
