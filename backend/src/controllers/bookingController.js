const Booking = require('../models/Booking');
const Equipment = require('../models/Equipment');
const service = require('../services/bookingService');
const realtime = require('../realtime');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination } = require('../utils/helpers');

const isStaff = (u) => u.role === 'staff' || u.role === 'admin';

const populateStaff = [
  { path: 'equipment_id', select: 'name image category' },
  { path: 'student_id', select: 'name email' },
  { path: 'verifier_id', select: 'name' },
];
const populateStudent = [
  { path: 'equipment_id', select: 'name image category' },
  { path: 'verifier_id', select: 'name' },
];
const populateFor = (user) => (isStaff(user) ? populateStaff : populateStudent);

// Flatten populated refs: keep *_id as plain ids, add equipment/student/verifier objects.
function present(doc) {
  const j = doc.toJSON();
  const out = { ...j };
  for (const [field, key] of [['equipment_id', 'equipment'], ['student_id', 'student'], ['verifier_id', 'verifier']]) {
    const v = j[field];
    if (v && typeof v === 'object' && !v._bsontype) { // populated doc, not a bare ObjectId
      out[key] = v;
      out[field] = v.id;
    }
  }
  return out;
}

function validateCreate(body) {
  const errors = {};
  const { equipment_id: eid, quantity, expected_return_date: date } = body || {};
  if (typeof eid !== 'string' || !require('mongoose').isValidObjectId(eid)) errors.equipment_id = 'a valid equipment_id is required';
  if (!Number.isInteger(quantity) || quantity < 1) errors.quantity = 'quantity must be an integer >= 1';
  const d = typeof date === 'string' ? new Date(date) : null;
  if (!d || Number.isNaN(d.getTime())) errors.expected_return_date = 'expected_return_date must be a valid date string';
  else if (d.getTime() <= Date.now()) errors.expected_return_date = 'expected_return_date must be in the future';
  if (Object.keys(errors).length) throw new ApiError(400, 'Validation failed', errors);
  return { equipmentId: eid, quantity, expectedReturnDate: d };
}

async function loadVisible(req) {
  const filter = { _id: req.params.id };
  if (!isStaff(req.user)) filter.student_id = req.user._id; // students: other people's bookings look like 404
  const booking = await Booking.findOne(filter).populate(populateFor(req.user));
  if (!booking) throw new ApiError(404, 'Booking not found');
  return booking;
}

async function respondWith(res, status, bookingId, user) {
  const full = await Booking.findById(bookingId).populate(populateFor(user));
  res.status(status).json({ data: present(full) });
}

exports.create = asyncHandler(async (req, res) => {
  const input = validateCreate(req.body);
  const { booking, equipment } = await service.createBooking({ ...input, studentId: req.user._id });
  realtime.emitBooking('booking.created', booking, equipment);
  realtime.emitAvailability(equipment);
  await respondWith(res, 201, booking._id, req.user);
});

async function listWith(req, res, baseFilter) {
  const { page, limit, skip } = parsePagination(req.query, 100);
  const filter = { ...baseFilter };
  if (req.query.status) {
    if (!Booking.STATUSES.includes(req.query.status)) throw new ApiError(400, 'Invalid status filter');
    filter.status = req.query.status;
  }
  const [items, total] = await Promise.all([
    Booking.find(filter).sort({ created_at: -1 }).skip(skip).limit(limit).populate(populateFor(req.user)),
    Booking.countDocuments(filter),
  ]);
  res.json({ data: items.map(present), pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}

exports.list = asyncHandler(async (req, res) => {
  const filter = {};
  const mongoose = require('mongoose');
  if (isStaff(req.user)) {
    if (req.query.equipment_id) {
      if (!mongoose.isValidObjectId(req.query.equipment_id)) throw new ApiError(400, 'Invalid equipment_id filter');
      filter.equipment_id = req.query.equipment_id;
    }
    if (req.query.student_id) {
      if (!mongoose.isValidObjectId(req.query.student_id)) throw new ApiError(400, 'Invalid student_id filter');
      filter.student_id = req.query.student_id;
    }
  } else {
    filter.student_id = req.user._id;
  }
  await listWith(req, res, filter);
});

exports.listForEquipment = asyncHandler(async (req, res) => {
  if (!(await Equipment.exists({ _id: req.params.id }))) throw new ApiError(404, 'Equipment not found');
  await listWith(req, res, { equipment_id: req.params.id });
});

exports.getOne = asyncHandler(async (req, res) => {
  res.json({ data: present(await loadVisible(req)) });
});

exports.cancel = asyncHandler(async (req, res) => {
  // Students: own bookings only. Staff/admin: any booking.
  const ownerId = isStaff(req.user) ? undefined : req.user._id;
  const { booking, equipment } = await service.transition(req.params.id, 'cancelled', { ownerId });
  realtime.emitBooking('booking.cancelled', booking, equipment);
  realtime.emitAvailability(equipment);
  await respondWith(res, 200, booking._id, req.user);
});

exports.approve = asyncHandler(async (req, res) => {
  const { booking, equipment } = await service.transition(req.params.id, 'confirmed', { extra: { verifier_id: req.user._id } });
  realtime.emitBooking('booking.updated', booking, equipment);
  await respondWith(res, 200, booking._id, req.user);
});

exports.updateStatus = asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  if (!Booking.STATUSES.includes(status)) {
    throw new ApiError(400, 'Validation failed', { status: `status must be one of: ${Booking.STATUSES.join(', ')}` });
  }
  const extra = {};
  if (status === 'confirmed') extra.verifier_id = req.user._id;
  if (status === 'completed') extra.actual_return_date = new Date();
  const { booking, equipment } = await service.transition(req.params.id, status, { extra });
  realtime.emitBooking(status === 'cancelled' ? 'booking.cancelled' : 'booking.updated', booking, equipment);
  if (status === 'cancelled' || status === 'completed') realtime.emitAvailability(equipment); // stock was released
  await respondWith(res, 200, booking._id, req.user);
});
