const router=require('express').Router();
const {auth,route}=require('../middleware/http');
const {requirePermission:allowed}=require('../permissions');
const controller=require('../controllers/sales');

router.get('/venta/:id',auth,allowed('sales:write'),route(controller.createPage));
router.post('/registrarventas/:id',auth,allowed('sales:write'),route(controller.register));
router.get('/verventas',auth,route(controller.list));
router.post('/eliminarventa/:id',auth,allowed('sales:write'),route(controller.cancel));
module.exports=router;
