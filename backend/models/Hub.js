const mongoose = require('mongoose');

const hubSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  city: { type: String, required: true, trim: true, maxlength: 80 },
  pincode: { type: String, required: true, match: [/^\d{6}$/, 'Pincode must contain exactly 6 digits'] },
  isOperational: { type: Boolean, default: true },
}, { timestamps: true, collection: 'hubs' });

module.exports = mongoose.model('Hub', hubSchema);
