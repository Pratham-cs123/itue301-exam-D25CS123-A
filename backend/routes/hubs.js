const express = require('express');
const hubCache = require('../config/cache');
const Hub = require('../models/Hub');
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

router.patch('/:id', authGuard, authorize('agent'), async (req, res, next) => {
  try {
    const hub = await Hub.findById(req.params.id);
    if (!hub) return res.status(404).json({ success: false, message: 'Hub not found.' });
    hub.isOperational = typeof req.body?.isOperational === 'boolean' ? req.body.isOperational : !hub.isOperational;
    await hub.save();
    hubCache.del(HUBS_KEY);
    return res.json({ success: true, data: { hub } });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
