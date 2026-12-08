const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 80 },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'],
  },
  password: { type: String, required: true, select: false, minlength: 8 },
  phone: { type: String, trim: true, match: [/^[+\d][\d\s()-]{6,19}$/, 'Enter a valid phone number'] },
  role: { type: String, enum: ['customer', 'agent', 'admin'], default: 'customer' },
}, { timestamps: true, collection: 'customers' });

module.exports = mongoose.model('Customer', customerSchema);
