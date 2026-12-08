const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Hub = require('../models/Hub');
const Parcel = require('../models/Parcel');

const models = [Customer, Hub, Parcel];
const legacyCollections = [['customers', 'Customer'], ['hubs', 'Hub'], ['parcels', 'Parcel']];

async function migrateLegacyCollections() {
  const db = mongoose.connection.db;
  for (const [oldName, newName] of legacyCollections) {
    const oldExists = await db.listCollections({ name: oldName }, { nameOnly: true }).hasNext();
    if (!oldExists) continue;

    const newExists = await db.listCollections({ name: newName }, { nameOnly: true }).hasNext();
    if (newExists) {
      throw new Error(`Both ${oldName} and ${newName} collections exist. Merge them before starting SwiftParcel.`);
    }
    await db.collection(oldName).rename(newName);
    console.log(`[DB] Renamed collection ${oldName} to ${newName}`);
  }
}

async function ensureModelCollectionsAndIndexes() {
  const db = mongoose.connection.db;
  for (const model of models) {
    const exists = await db.listCollections({ name: model.collection.name }, { nameOnly: true }).hasNext();
    if (!exists) await model.createCollection();
    await model.createIndexes();
  }
}

async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI is not defined. Create backend/.env from .env.example');
  }
  await mongoose.connect(uri, { autoCreate: false, autoIndex: false });
  await migrateLegacyCollections();
  await ensureModelCollectionsAndIndexes();
  console.log(`[DB] Connected to MongoDB: ${mongoose.connection.name}`);
}

module.exports = connectDB;
