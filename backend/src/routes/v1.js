const router = require('express').Router();
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const config = require('../config');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, authorize } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const equipment = require('../controllers/equipmentController');
const booking = require('../controllers/bookingController');

router.post('/auth/login', rateLimit, asyncHandler(async (req,res) => {
  const {username,password} = req.body || {};
  if(typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password)
    throw new ApiError(422,'Username and password are required');
  const user = await User.findOne({username:username.trim().toLowerCase()}).select('+password');
  if(!user || !user.isActive || !['student','staff'].includes(user.role) || !(await user.comparePassword(password)))
    throw new ApiError(401,'Invalid username or password');
  const accessToken = jwt.sign({sub:String(user._id),role:user.role},config.jwtSecret,{expiresIn:config.jwtExpiresIn});
  res.json({accessToken,user:user.toJSON()});
}));
function publicCatalogue(req,res,next){
  req.user={role:'student'}; // only used for the public catalogue's visibility filter
  next();
}
function versionedPage(req,res,next){
  const send=res.json.bind(res);
  res.json=(value)=>{
    if(value.pagination){const p=value.pagination;return send({data:value.data,meta:{page:p.page,limit:p.limit,total:p.total,totalPages:p.pages}});}
    return send(value);
  };next();
}
function idOr404(req,res,next){
  if(!mongoose.isValidObjectId(req.params.id))return next(new ApiError(404,'Resource not found'));
  next();
}
router.get('/resources',publicCatalogue,versionedPage,(req,res,next)=>{req.query.search=req.query.q;next();},equipment.list);
router.get('/resources/:id',publicCatalogue,idOr404,equipment.getOne);
router.post('/bookings',authenticate,authorize('student'),booking.create);
router.get('/bookings/mine',authenticate,authorize('student'),versionedPage,booking.list);
router.get('/bookings',authenticate,authorize('staff'),versionedPage,booking.list);
router.patch('/bookings/:id/status',authenticate,authorize('staff'),idOr404,booking.updateStatus);
module.exports=router;
