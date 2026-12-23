const router=require('express').Router();
const {auth,route}=require('../middleware/http');
const controller=require('../controllers/assistant');
router.get('/asistente',auth,route(controller.list));
router.post('/asistente',auth,route(controller.ask));
module.exports=router;
