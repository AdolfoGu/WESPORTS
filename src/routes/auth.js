const router=require('express').Router();
const {auth,route}=require('../middleware/http');
const {requirePermission:allowed}=require('../permissions');
const controller=require('../controllers/auth');
const passport=require('passport');
const {sameUser}=require('../security');

router.get('/',controller.loginPage);
router.get('/signup',controller.signupPage);
router.post('/signup',route(controller.signup));
router.post('/index',passport.authenticate('local-signin',{successRedirect:'/catalogo',failureRedirect:'/',failureFlash:{type:'signinMessage',message:'Correo electrónico o contraseña incorrectos.'}}));
router.get('/profile',auth,controller.profile);
router.get('/editusuario/:id',auth,sameUser,route(controller.editPage));
router.post('/editusuario/:id',auth,sameUser,route(controller.editProfile));
router.post('/deleteusuario/:id',auth,sameUser,controller.deleteAccount);
router.post('/logout',controller.logout);
module.exports=router;
