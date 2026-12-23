const multer=require('multer');
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1,fields:90,parts:91,fieldSize:4096,fieldNameSize:64}}).single('image');
function acceptUpload(req,res,next){
 if(process.env.ENABLE_UPLOADS!=='true')return res.status(503).send('Carga de imágenes deshabilitada por configuración.');
 upload(req,res,next);
}
const bulkUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:2*1024*1024,files:11,fields:1,parts:12,fieldSize:256,fieldNameSize:64}}).fields([{name:'template',maxCount:1},{name:'images',maxCount:10}]);
let activeBulk=0;
function acceptBulkUpload(req,res,next){
 if(process.env.ENABLE_UPLOADS!=='true')return res.status(503).send('Carga de imágenes deshabilitada por configuración.');
 if(!req.is('multipart/form-data'))return res.status(400).send('Se requiere formulario de carga.');
 if(activeBulk>=2)return res.status(503).send('Hay otras cargas en proceso. Intenta nuevamente.');
 activeBulk++;let released=false;const release=()=>{if(!released){released=true;activeBulk--;}};
 res.once('finish',release);res.once('close',release);
 bulkUpload(req,res,err=>{if(err)return res.status(400).render('catalog-import',{operationError:'Carga no válida. Máximo 10 imágenes de 2 MiB y un CSV.'});next();});
}
module.exports={acceptUpload,acceptBulkUpload};
