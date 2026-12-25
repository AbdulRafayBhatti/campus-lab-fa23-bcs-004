const router = require('express').Router();
const ctrl = require('../controllers/bookingController');
const { authenticate, authorize } = require('../middleware/auth');
const validateObjectId = require('../middleware/validateObjectId');

router.use(authenticate);
router.post('/', authorize('student'), ctrl.create);
router.get('/', ctrl.list);
router.get('/:id', validateObjectId(), ctrl.getOne);
router.post('/:id/cancel', validateObjectId(), ctrl.cancel);
router.post('/:id/approve', authorize('staff', 'admin'), validateObjectId(), ctrl.approve);
router.put('/:id/status', authorize('staff', 'admin'), validateObjectId(), ctrl.updateStatus);

module.exports = router;
