const express = require('express');
const mongoose = require('mongoose');
const Parcel = require('../models/Parcel');
const Hub = require('../models/Hub');
const Customer = require('../models/Customer');
const authGuard = require('../middleware/authGuard');
const authorize = require('../middleware/authorize');
const validateParcel = require('../middleware/validateParcel');
const parcelEvents = require('../events/parcelEvents');

const router = express.Router();
const FLOW = ['booked', 'in-transit', 'out-for-delivery', 'delivered'];
const VALID_STATUSES = [...FLOW, 'cancelled'];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get('/', authGuard, authorize('agent'), async (req, res, next) => {
  try {
    const query = {};
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      const requestedStatus = req.query.status.trim();
      if (!VALID_STATUSES.includes(requestedStatus)) {
        return res.status(400).json({ success: false, message: 'Invalid status filter.' });
      }
      query.status = requestedStatus;
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      query.trackingId = { $regex: escapeRegex(req.query.search.trim()), $options: 'i' };
    }

    const parcels = await Parcel.find(query)
      .populate('customerId', 'name email phone')
      .populate('originHubId', 'name city pincode isOperational')
      .sort({ createdAt: -1 });
    return res.json({ success: true, data: { parcels } });
  } catch (error) {
    next(error);
  }
});

router.post('/', authGuard, authorize('customer'), validateParcel, async (req, res, next) => {
  try {
    const hub = await Hub.findById(req.body.originHubId);
    if (!hub || !hub.isOperational) {
      return res.status(400).json({ success: false, message: 'Origin hub does not exist or is not operational.' });
    }
    const weightKg = Number(req.body.weightKg);
    const baseCharge = 50 + 20 * weightKg;
    const charge = Math.round(req.body.serviceType === 'express' ? baseCharge * 1.5 : baseCharge);
    const trackingId = `SP${Date.now()}${Math.floor(1000 + Math.random() * 9000)}`;
    const parcel = await Parcel.create({
      trackingId,
      customerId: req.user.id,
      originHubId: hub._id,
      destinationCity: req.body.destinationCity.trim(),
      weightKg,
      serviceType: req.body.serviceType || 'standard',
      charge,
    });
    const customer = await Customer.findById(req.user.id).select('email');

    // EventEmitter invokes the listener synchronously, but the listener returns at its first await.
    // The 2 second simulated delivery therefore does not delay this response.
    parcelEvents.emit('parcel-booked', {
      trackingId: parcel.trackingId,
      destinationCity: parcel.destinationCity,
      email: customer?.email || 'unknown',
    });
    return res.status(201).json({ success: true, data: { parcel } });
  } catch (error) {
    next(error);
  }
});

router.get('/my', authGuard, authorize('customer'), async (req, res, next) => {
  try {
    const parcels = await Parcel.find({ customerId: req.user.id })
      .populate('originHubId', 'name city')
      .sort({ createdAt: -1 });
    return res.json({ success: true, data: { parcels } });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/cancel', authGuard, authorize('customer'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid parcel ID.' });
    }
    const parcel = await Parcel.findById(req.params.id);
    if (!parcel) return res.status(404).json({ success: false, message: 'Parcel not found.' });
    if (parcel.customerId.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only cancel your own parcels.' });
    }
    if (parcel.status !== 'booked') {
      return res.status(400).json({ success: false, message: 'Only booked parcels can be cancelled.' });
    }
    parcel.status = 'cancelled';
    await parcel.save();
    return res.json({ success: true, data: { parcel } });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/status', authGuard, authorize('agent'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid parcel ID.' });
    }
    const parcel = await Parcel.findById(req.params.id);
    if (!parcel) return res.status(404).json({ success: false, message: 'Parcel not found.' });
    if (parcel.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Cancelled parcels cannot be updated.' });
    }
    const currentIndex = FLOW.indexOf(parcel.status);
    if (currentIndex === -1) {
      return res.status(400).json({ success: false, message: 'This parcel status cannot be updated.' });
    }
    if (currentIndex === FLOW.length - 1) {
      return res.status(400).json({ success: false, message: 'Delivered parcels cannot be updated further.' });
    }
    const nextStatus = FLOW[currentIndex + 1];
    if (typeof req.body?.status !== 'string' || req.body.status !== nextStatus) {
      return res.status(400).json({
        success: false,
        message: `Invalid status transition. Parcel must move from ${parcel.status} to ${nextStatus}.`,
      });
    }
    parcel.status = nextStatus;
    await parcel.save();
    await parcel.populate([
      { path: 'customerId', select: 'name email phone' },
      { path: 'originHubId', select: 'name city pincode isOperational' },
    ]);
    return res.json({ success: true, data: { parcel } });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
