const router = require('express').Router();
const ctrl = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
router.post('/register', rateLimit, ctrl.register);
router.post('/login', rateLimit, ctrl.login);
router.get('/me', authenticate, ctrl.me);
module.exports = router;
