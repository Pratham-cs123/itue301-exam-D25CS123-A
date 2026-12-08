require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const Hub = require('./models/Hub');

const hubs = [
  { name: 'Ahmedabad Central', city: 'Ahmedabad', pincode: '380001', isOperational: true },
  { name: 'Vadodara Hub', city: 'Vadodara', pincode: '390001', isOperational: true },
  { name: 'Surat South', city: 'Surat', pincode: '395003', isOperational: false },
];

connectDB()
  .then(async () => {
    for (const hub of hubs) {
      await Hub.updateOne({ name: hub.name }, { $set: hub }, { upsert: true, runValidators: true });
    }
    console.log(`[SEED] ${hubs.length} hubs are ready.`);
  })
  .catch((error) => {
    console.error(`[SEED] ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
