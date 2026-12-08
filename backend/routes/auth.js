const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const Customer = require('../models/Customer');

const router = express.Router();
const publicCustomer = (customer) => ({
  id: customer._id,
  name: customer.name,
  email: customer.email,
  phone: customer.phone,
  role: customer.role,
});

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !email.trim() || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ success: false, message: 'Name, a valid email, and a password of at least 8 characters are required.' });
    }
    const hashedPassword = await bcrypt.hash(password, 12);
    const customer = await Customer.create({ name, email, password: hashedPassword, phone: typeof phone === 'string' && phone.trim() ? phone.trim() : undefined, role: 'customer' });
    return res.status(201).json({ success: true, data: { customer: publicCustomer(customer) } });
  } catch (error) {
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string') {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }
    const customer = await Customer.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!customer || !(await bcrypt.compare(password, customer.password))) {
      return res.status(401).json({ success: false, message: 'Email or password is incorrect.' });
    }
    const token = jwt.sign({ id: customer._id.toString(), role: customer.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
    return res.json({ success: true, data: { token, customer: publicCustomer(customer), role: customer.role } });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
