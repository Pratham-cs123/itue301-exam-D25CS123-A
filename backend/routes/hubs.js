const express = require('express');
const mongoose = require('mongoose');
const hubCache = require('../config/cache');
const Hub = require('../models/Hub');
const Parcel = require('../models/Parcel');
const authGuard = require('../middleware/authGuard');
const authorize = require('../middleware/authorize');

const router = express.Router();
const HUBS_KEY = 'hubs:all';

router.get('/', async (req, res, next) => {
  try {
    const cached = hubCache.get(HUBS_KEY);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json({ success: true, data: { hubs: cached } });
    }
    const hubs = await Hub.find().sort({ city: 1, name: 1 }).lean();
    hubCache.set(HUBS_KEY, hubs);
    res.set('X-Cache', 'MISS');
    return res.json({ success: true, data: { hubs } });
  } catch (error) {
    next(error);
  }
});

router.post('/', authGuard, authorize('agent'), async (req, res, next) => {
  try {
    const { name, city, pincode, isOperational = true } = req.body || {};
    const errors = [];
    if (typeof name !== 'string' || !name.trim()) errors.push('Hub name is required.');
    if (typeof city !== 'string' || !city.trim()) errors.push('City is required.');
    if (typeof pincode !== 'string' || !/^\d{6}$/.test(pincode.trim())) errors.push('Pincode must contain exactly 6 digits.');
    if (typeof isOperational !== 'boolean') errors.push('isOperational must be a boolean.');

    if (errors.length) {
      return res.status(400).json({ success: false, message: errors[0], errors });
    }

    const existing = await Hub.findOne({
      name: { $regex: `^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    });
    if (existing) {
      return res.status(409).json({ success: false, message: 'A hub with this name already exists.' });
    }

    const hub = await Hub.create({
      name: name.trim(),
      city: city.trim(),
      pincode: pincode.trim(),
      isOperational,
    });
    hubCache.del(HUBS_KEY);
    return res.status(201).json({ success: true, data: { hub } });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id', authGuard, authorize('agent'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid hub ID.' });
    }
    if (typeof req.body?.isOperational !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isOperational must be a boolean.' });
    }
    const hub = await Hub.findById(req.params.id);
    if (!hub) return res.status(404).json({ success: false, message: 'Hub not found.' });
    hub.isOperational = req.body.isOperational;
    await hub.save();
    hubCache.del(HUBS_KEY);
    return res.json({ success: true, data: { hub } });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', authGuard, authorize('agent'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid hub ID.' });
    }
    const hub = await Hub.findById(req.params.id);
    if (!hub) return res.status(404).json({ success: false, message: 'Hub not found.' });

    const inUse = await Parcel.exists({ originHubId: hub._id });
    if (inUse) {
      return res.status(409).json({
        success: false,
        message: 'Cannot remove a hub linked to existing parcels. Deactivate it instead.',
      });
    }

    await hub.deleteOne();
    hubCache.del(HUBS_KEY);
    return res.json({ success: true, data: { hub } });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
