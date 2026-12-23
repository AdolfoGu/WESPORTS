const router=require('express').Router();
const {auth,route}=require('../middleware/http');
const controller=require('../controllers/reports');
router.get('/reportes',auth,route(controller.list));
module.exports=router;
