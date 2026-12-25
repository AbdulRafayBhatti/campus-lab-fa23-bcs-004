const Equipment = require('../models/Equipment');
const Booking = require('../models/Booking');
const ApiError = require('../utils/ApiError');
const cache = require('../services/cache');
const realtime = require('../realtime');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, pick, parsePagination } = require('../utils/helpers');

const WRITABLE = ['name', 'description', 'category', 'condition', 'status', 'image'];
const isStaff = (user) => user.role === 'staff' || user.role === 'admin';

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const staff = isStaff(req.user);
  const filter = {};
  if (req.query.category) filter.category = String(req.query.category);
  const search = req.query.search ? String(req.query.search).slice(0, 100) : '';
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { description: rx }, { category: rx }];
  }
  if (staff) {
    if (req.query.status) filter.status = String(req.query.status);
  } else {
    // Students never see retired equipment.
    filter.status = req.query.status && req.query.status !== 'retired' ? String(req.query.status) : { $ne: 'retired' };
  }
  if (req.query.available === 'true') filter.available_quantity = { $gt: 0 };

  // Cache key covers the role class and every input that shapes the result.
  const variant = cache.variantKey({
    role: staff ? 'staff' : 'student',
    page,
    limit,
    search,
    category: req.query.category ? String(req.query.category) : '',
    status: req.query.status ? String(req.query.status) : '',
    available: req.query.available === 'true',
  });

  const { value, status } = await cache.cachedList(variant, async () => {
    const [items, total] = await Promise.all([
      Equipment.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
      Equipment.countDocuments(filter),
    ]);
    return { data: items.map((i) => i.toJSON()), pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
  });
  res.set('X-Cache', status).json(value);
});

exports.getOne = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { value: item, status } = await cache.cachedDetail(id, async () => {
    const doc = await Equipment.findById(id);
    return doc ? doc.toJSON() : null;
  });
  // Role check happens AFTER the cache so one cached copy is safe for every role.
  if (!item || (item.status === 'retired' && !isStaff(req.user))) throw new ApiError(404, 'Equipment not found');
  res.set('X-Cache', status).json({ data: item });
});

exports.create = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const total = body.total_quantity;
  // available_quantity is server-controlled: a new item starts fully available.
  const item = await Equipment.create({ ...pick(body, WRITABLE), total_quantity: total, available_quantity: total });
  await cache.invalidateEquipment(item.id);
  realtime.emitAvailability(item);
  res.status(201).json({ data: item });
});

exports.update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const updates = pick(body, WRITABLE);

  // Validate the non-quantity fields against the schema before touching the DB.
  const existing = await Equipment.findById(id);
  if (!existing) throw new ApiError(404, 'Equipment not found');
  const candidate = new Equipment({
    ...existing.toObject(),
    ...updates,
    total_quantity: body.total_quantity !== undefined ? body.total_quantity : existing.total_quantity,
  });
  const err = candidate.validateSync();
  if (err) throw err;

  // Pipeline update so quantity math is atomic on the server:
  // reserved = total - available; new available = newTotal - reserved.
  const set = { updated_at: '$$NOW' };
  for (const [k, v] of Object.entries(updates)) set[k] = { $literal: v };
  const filter = { _id: id };
  if (body.total_quantity !== undefined) {
    const n = body.total_quantity;
    const reserved = { $subtract: ['$total_quantity', '$available_quantity'] };
    set.total_quantity = n;
    set.available_quantity = { $subtract: [n, reserved] };
    filter.$expr = { $gte: [n, reserved] };
  }

  const updated = await Equipment.findOneAndUpdate(filter, [{ $set: set }], { new: true });
  if (!updated) {
    // Filter missed: either deleted meanwhile, or new total is below units currently reserved.
    if (!(await Equipment.exists({ _id: id }))) throw new ApiError(404, 'Equipment not found');
    throw new ApiError(409, 'total_quantity cannot be lower than units currently reserved or on loan');
  }
  await cache.invalidateEquipment(id);
  realtime.emitAvailability(updated);
  res.json({ data: updated });
});

exports.remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!(await Equipment.exists({ _id: id }))) throw new ApiError(404, 'Equipment not found');
  const active = await Booking.countDocuments({ equipment_id: id, status: { $in: Booking.RESERVING } });
  if (active > 0) throw new ApiError(409, 'Equipment has pending or confirmed bookings; resolve them or set status to retired');
  await Equipment.deleteOne({ _id: id });
  await cache.invalidateEquipment(id);
  realtime.emitEquipmentRemoved(id);
  res.status(204).send();
});

// Distinct, sorted categories used by the catalogue filter.
exports.categories = asyncHandler(async (req, res) => {
  const match = isStaff(req.user) ? {} : { status: { $ne: 'retired' } };
  const categories = await Equipment.distinct('category', match);
  res.json({ data: categories.filter(Boolean).sort((a, b) => a.localeCompare(b)) });
});
