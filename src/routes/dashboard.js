const router=require('express').Router();
const {auth,route}=require('../middleware/http');
const controller=require('../controllers/dashboard');
router.get('/resumen',auth,route(controller.list));
module.exports=router;
