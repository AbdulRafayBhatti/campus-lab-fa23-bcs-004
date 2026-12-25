const User=require('../models/User');
const ApiError=require('../utils/ApiError');
const asyncHandler=require('../utils/asyncHandler');
const {parsePagination}=require('../utils/helpers');
exports.listUsers=asyncHandler(async(req,res)=>{
 const {page,limit,skip}=parsePagination(req.query,100);
 const filter={};
 if(req.query.role){if(!User.ROLES.includes(req.query.role))throw new ApiError(400,'Invalid role filter');filter.role=req.query.role;}
 if(req.query.search){const rx=new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g,'\\$&').slice(0,100),'i');filter.$or=[{name:rx},{email:rx}];}
 const [data,total]=await Promise.all([User.find(filter).sort({created_at:-1}).skip(skip).limit(limit),User.countDocuments(filter)]);
 res.json({data:data.map(u=>u.toJSON()),pagination:{page,limit,total,pages:Math.ceil(total/limit)}});
});
exports.updateUser=asyncHandler(async(req,res)=>{
 const {id}=req.params;const {role,isActive}=req.body||{};
 if(role===undefined&&isActive===undefined)throw new ApiError(400,'Provide role or isActive');
 if(role!==undefined&&!User.ROLES.includes(role))throw new ApiError(400,'Invalid role');
 if(isActive!==undefined&&typeof isActive!=='boolean')throw new ApiError(400,'isActive must be boolean');
 if(String(req.user._id)===id&&isActive===false)throw new ApiError(409,'You cannot deactivate your own account');
 const patch={};if(role!==undefined)patch.role=role;if(isActive!==undefined)patch.isActive=isActive;
 const user=await User.findByIdAndUpdate(id,{$set:patch},{new:true,runValidators:true});
 if(!user)throw new ApiError(404,'User not found');
 res.json({data:user});
});
exports.createStaff=asyncHandler(async(req,res)=>{
 const {name,email,password,role='staff'}=req.body||{};
 if(typeof name!=='string'||!name.trim()||typeof email!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=='string'||password.length<8||!['staff','admin'].includes(role))throw new ApiError(400,'Valid name, email, password (8+ chars), and staff/admin role are required');
 if(await User.exists({email:email.toLowerCase().trim()}))throw new ApiError(409,'Email already registered');
 const user=await User.create({name,email,password,role});res.status(201).json({data:user});
});
