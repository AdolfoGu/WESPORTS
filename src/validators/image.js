const safeImageName=(buf,mime)=>{
 if(!Buffer.isBuffer(buf))return null;
 if(mime==='image/png'&&buf.length>=8&&buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return '.png';
 if(mime==='image/jpeg'&&buf.length>=3&&buf[0]===255&&buf[1]===216&&buf[2]===255)return '.jpg';
 return null;
};
module.exports={safeImageName};
