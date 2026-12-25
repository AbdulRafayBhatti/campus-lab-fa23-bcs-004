const mongoose = require('mongoose');

const CONDITIONS = ['new', 'good', 'fair', 'poor'];
const STATUSES = ['active', 'maintenance', 'retired'];
const isInt = { validator: Number.isInteger, message: '{PATH} must be an integer' };

const equipmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 2000 },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    total_quantity: { type: Number, required: true, min: 0, validate: isInt },
    available_quantity: { type: Number, required: true, min: 0, validate: isInt },
    condition: { type: String, enum: CONDITIONS, default: 'good' },
    status: { type: String, enum: STATUSES, default: 'active' },
    image: { type: String, default: '', trim: true, maxlength: 500 },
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

equipmentSchema.index({ category: 1, status: 1 });
equipmentSchema.index({ name: 1 });

const Equipment = mongoose.model('Equipment', equipmentSchema);
Equipment.CONDITIONS = CONDITIONS;
Equipment.STATUSES = STATUSES;
module.exports = Equipment;
