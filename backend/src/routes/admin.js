const router=require('express').Router();
const {authenticate,authorize}=require('../middleware/auth');
const ctrl=require('../controllers/adminController');
router.use(authenticate,authorize('admin'));
router.get('/users',ctrl.listUsers);
router.post('/users',ctrl.createStaff);
router.patch('/users/:id',ctrl.updateUser);
module.exports=router;
