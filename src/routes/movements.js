const router=require('express').Router();
const {auth,route}=require('../middleware/http');
const {requirePermission:allowed}=require('../permissions');
const controller=require('../controllers/movements');
router.get('/movimientos',auth,allowed('inventory:write'),route(controller.list));
module.exports=router;
