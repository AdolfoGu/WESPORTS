const path=require('node:path');
const sourceDir=path.resolve(__dirname,'..');
const viewsDir=path.join(sourceDir,'views');
const publicDir=path.join(sourceDir,'public');
const uploadsDir=path.resolve(process.env.UPLOAD_DIR||path.join(sourceDir,'../uploads'));
module.exports={sourceDir,viewsDir,publicDir,uploadsDir};
