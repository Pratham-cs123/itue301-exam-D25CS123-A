const mongoose = require('mongoose');

module.exports = function validateParcel(req, res, next) {
  const { originHubId, destinationCity, weightKg, serviceType = 'standard' } = req.body || {};
  const errors = [];

  if (!originHubId || !mongoose.isValidObjectId(originHubId)) errors.push('A valid originHubId is required.');
  if (typeof destinationCity !== 'string' || !destinationCity.trim()) errors.push('destinationCity must not be empty.');
  if (typeof weightKg !== 'number' || !Number.isFinite(weightKg)) errors.push('weightKg must be a number.');
  else if (weightKg < 0.1 || weightKg > 30) errors.push('weightKg must be between 0.1 and 30.');
  if (!['standard', 'express'].includes(serviceType)) errors.push('serviceType must be standard or express.');

  if (errors.length) return res.status(400).json({ success: false, message: 'Invalid parcel details.', errors });
  next();
};
