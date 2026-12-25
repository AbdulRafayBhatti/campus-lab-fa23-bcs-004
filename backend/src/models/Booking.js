const mongoose = require('mongoose');

const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];
// Statuses that hold (reserve) inventory.
const RESERVING = ['pending', 'confirmed'];

const bookingSchema = new mongoose.Schema(
  {
    equipment_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Equipment', required: true, index: true },
    student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    verifier_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    quantity: { type: Number, required: true, min: 1, validate: { validator: Number.isInteger, message: 'quantity must be an integer' } },
    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    expected_return_date: { type: Date, required: true },
    actual_return_date: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

const Booking = mongoose.model('Booking', bookingSchema);
Booking.STATUSES = STATUSES;
Booking.RESERVING = RESERVING;
module.exports = Booking;
