const router=require('express').Router();
const {auth,route}=require('../middleware/http');
const {requirePermission:allowed}=require('../permissions');
const controller=require('../controllers/inventory');

router.get('/inventario',auth,route(controller.list));
router.get('/inventario/valoracion',auth,allowed('inventory:write'),route(controller.valuationPage));
router.get('/inventario/planificacion',auth,allowed('inventory:write'),route(controller.planningPage));
router.get('/agregarinventario',auth,allowed('inventory:write'),route(controller.createPage));
router.post('/addinventario',auth,allowed('inventory:write'),route(controller.create));
router.get('/editarinventario/:id',auth,allowed('inventory:write'),route(controller.editPage));
router.post('/editarinventario/:id',auth,allowed('inventory:write'),route(controller.edit));
router.post('/eliminarinventario/:id',auth,allowed('inventory:write'),route(controller.remove));
module.exports=router;
