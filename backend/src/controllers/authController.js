const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const signToken = (user) =>
  jwt.sign({ sub: user._id.toString(), role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });

const isEmail = (s) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

// Public registration ALWAYS creates a student. Staff/admin accounts are created by seed/admin only.
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};
  const errors = {};
  if (typeof name !== 'string' || !name.trim()) errors.name = 'name is required';
  if (!isEmail(email)) errors.email = 'a valid email is required';
  if (typeof password !== 'string' || password.length < 8) errors.password = 'password must be at least 8 characters';
  if (Object.keys(errors).length) throw new ApiError(400, 'Validation failed', errors);

  if (await User.exists({ email: email.toLowerCase().trim() })) throw new ApiError(409, 'Email already registered');

  const user = await User.create({ name, email, password, role: 'student' });
  res.status(201).json({ data: { token: signToken(user), user } });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!isEmail(email) || typeof password !== 'string' || !password) {
    throw new ApiError(400, 'Validation failed', { credentials: 'email and password are required' });
  }
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
  // Same message for unknown user and wrong password (no account enumeration).
  if (!user || !user.isActive || !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Invalid email or password');
  }
  res.json({ data: { token: signToken(user), user } });
});

exports.me = (req, res) => res.json({ data: { user: req.user } });
