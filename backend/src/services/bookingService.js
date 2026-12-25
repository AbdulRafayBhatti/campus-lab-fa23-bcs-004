const Booking = require('../models/Booking');
const Equipment = require('../models/Equipment');
const ApiError = require('../utils/ApiError');
const cache = require('./cache');

// Valid lifecycle: pending -> confirmed -> completed | cancelled  (pending -> cancelled also allowed).
const TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

/**
 * Atomically reserve `qty` units. A single conditional findOneAndUpdate checks stock AND
 * decrements it, so concurrent requests can never oversell (no read-then-write race).
 */
async function reserve(equipmentId, qty) {
  const eq = await Equipment.findOneAndUpdate(
    { _id: equipmentId, status: 'active', available_quantity: { $gte: qty } },
    { $inc: { available_quantity: -qty } },
    { new: true }
  );
  if (eq) {
    await cache.invalidateEquipment(equipmentId);
    return eq;
  }

  const current = await Equipment.findById(equipmentId);
  if (!current) throw new ApiError(404, 'Equipment not found');
  if (current.status !== 'active') throw new ApiError(409, 'This equipment is not currently available for loan');
  throw new ApiError(409, `Not enough units left (requested ${qty}, available ${current.available_quantity})`);
}

/** Atomically give units back, never exceeding total_quantity. */
async function release(equipmentId, qty) {
  const updated = await Equipment.findOneAndUpdate(
    { _id: equipmentId },
    [{ $set: { available_quantity: { $min: ['$total_quantity', { $add: ['$available_quantity', qty] }] }, updated_at: '$$NOW' } }],
    { new: true }
  );
  await cache.invalidateEquipment(equipmentId);
  return updated;
}

async function createBooking({ equipmentId, studentId, quantity, expectedReturnDate }) {
  const equipment = await reserve(equipmentId, quantity);
  try {
    const booking = await Booking.create({
      equipment_id: equipmentId,
      student_id: studentId,
      quantity,
      status: 'pending',
      expected_return_date: expectedReturnDate,
    });
    return { booking, equipment };
  } catch (err) {
    await release(equipmentId, quantity); // compensate so stock is not lost
    throw err;
  }
}

/**
 * Move a booking to `to`. The status change is one conditional update, so when two requests race
 * (e.g. double cancel) exactly one wins and only the winner releases inventory.
 */
async function transition(bookingId, to, { extra = {}, ownerId } = {}) {
  const fromStates = Object.keys(TRANSITIONS).filter((f) => TRANSITIONS[f].includes(to));
  const filter = { _id: bookingId, status: { $in: fromStates } };
  if (ownerId) filter.student_id = ownerId;

  const booking = await Booking.findOneAndUpdate(filter, { $set: { status: to, ...extra } }, { new: true });
  if (!booking) {
    const current = await Booking.findById(bookingId);
    if (!current || (ownerId && String(current.student_id) !== String(ownerId))) throw new ApiError(404, 'Booking not found');
    throw new ApiError(409, `Invalid status transition: ${current.status} -> ${to}`);
  }

  let equipment = null;
  if (to === 'cancelled' || to === 'completed') {
    equipment = await release(booking.equipment_id, booking.quantity);
  } else {
    equipment = await Equipment.findById(booking.equipment_id);
  }
  return { booking, equipment };
}

module.exports = { TRANSITIONS, reserve, release, createBooking, transition };
