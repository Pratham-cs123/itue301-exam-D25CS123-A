require('dotenv').config();
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const app = require('../server');
const connectDB = require('../config/db');
const hubCache = require('../config/cache');
const Customer = require('../models/Customer');
const Hub = require('../models/Hub');
const Parcel = require('../models/Parcel');

let server;
let baseUrl;
let agentToken;
let customerToken;
let otherCustomerToken;
let activeHub;
let inactiveHub;
let bookedParcel;
let cancelledParcel;

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await response.json();
  return { status: response.status, headers: response.headers, body: json };
}

describe('SwiftParcel Agent Module & Integration Tests', () => {
  before(async () => {
    process.env.MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/swiftparcel_test';
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-swiftparcel-suite';

    await connectDB();
    await Promise.all([
      Parcel.deleteMany({}),
      Hub.deleteMany({}),
      Customer.deleteMany({}),
    ]);
    hubCache.flushAll();

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;

    activeHub = await Hub.create({
      name: 'Ahmedabad Central',
      city: 'Ahmedabad',
      pincode: '380001',
      isOperational: true,
    });
    inactiveHub = await Hub.create({
      name: 'Surat South',
      city: 'Surat',
      pincode: '395003',
      isOperational: false,
    });

    const passwordHash = await bcrypt.hash('Password123!', 10);
    await Customer.create({
      name: 'Ops Agent',
      email: 'agent@swiftparcel.test',
      password: passwordHash,
      role: 'agent',
    });

    const regAlice = await api('/api/v1/auth/register', {
      method: 'POST',
      body: {
        name: 'Alice Customer',
        email: 'alice@swiftparcel.test',
        password: 'Password123!',
        phone: '+919876543210',
        role: 'agent', // Attempt privilege escalation on registration
      },
    });
    assert.equal(regAlice.status, 201);
    assert.equal(regAlice.body.data.customer.role, 'customer');

    const regBob = await api('/api/v1/auth/register', {
      method: 'POST',
      body: {
        name: 'Bob Customer',
        email: 'bob@swiftparcel.test',
        password: 'Password123!',
      },
    });
    assert.equal(regBob.status, 201);

    const agentLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'agent@swiftparcel.test', password: 'Password123!' },
    });
    assert.equal(agentLogin.status, 200);
    assert.equal(agentLogin.body.data.role, 'agent');
    agentToken = agentLogin.body.data.token;

    const aliceLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'alice@swiftparcel.test', password: 'Password123!' },
    });
    assert.equal(aliceLogin.status, 200);
    customerToken = aliceLogin.body.data.token;

    const bobLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'bob@swiftparcel.test', password: 'Password123!' },
    });
    assert.equal(bobLogin.status, 200);
    otherCustomerToken = bobLogin.body.data.token;

    const bookRes1 = await api('/api/v1/parcels', {
      method: 'POST',
      token: customerToken,
      body: {
        originHubId: activeHub._id.toString(),
        destinationCity: 'Mumbai',
        weightKg: 2.5,
        serviceType: 'express',
      },
    });
    assert.equal(bookRes1.status, 201);
    assert.equal(bookRes1.body.data.parcel.charge, 150);
    bookedParcel = bookRes1.body.data.parcel;

    const bookRes2 = await api('/api/v1/parcels', {
      method: 'POST',
      token: customerToken,
      body: {
        originHubId: activeHub._id.toString(),
        destinationCity: 'Pune',
        weightKg: 1,
        serviceType: 'standard',
      },
    });
    assert.equal(bookRes2.status, 201);
    const cancelRes = await api(`/api/v1/parcels/${bookRes2.body.data.parcel._id}/cancel`, {
      method: 'PATCH',
      token: customerToken,
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.parcel.status, 'cancelled');
    cancelledParcel = cancelRes.body.data.parcel;
  });

  after(async () => {
    await Promise.all([
      Parcel.deleteMany({}),
      Hub.deleteMany({}),
      Customer.deleteMany({}),
    ]);
    hubCache.close();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  describe('Authentication & Authorization', () => {
    it('rejects requests without token with 401', async () => {
      const resParcels = await api('/api/v1/parcels');
      assert.equal(resParcels.status, 401);

      const resStatus = await api(`/api/v1/parcels/${bookedParcel._id}/status`, {
        method: 'PATCH',
        body: { status: 'in-transit' },
      });
      assert.equal(resStatus.status, 401);

      const resHub = await api(`/api/v1/hubs/${activeHub._id}`, {
        method: 'PATCH',
        body: { isOperational: false },
      });
      assert.equal(resHub.status, 401);
    });

    it('rejects invalid or expired JWT with 401', async () => {
      const invalidRes = await api('/api/v1/parcels', { token: 'invalid.jwt.token' });
      assert.equal(invalidRes.status, 401);

      const expiredToken = jwt.sign(
        { id: new mongoose.Types.ObjectId().toString(), role: 'agent' },
        process.env.JWT_SECRET,
        { expiresIn: -10 },
      );
      const expiredRes = await api('/api/v1/parcels', { token: expiredToken });
      assert.equal(expiredRes.status, 401);
    });

    it('blocks customer from agent endpoints with 403', async () => {
      const listRes = await api('/api/v1/parcels', { token: customerToken });
      assert.equal(listRes.status, 403);

      const statusRes = await api(`/api/v1/parcels/${bookedParcel._id}/status`, {
        method: 'PATCH',
        token: customerToken,
        body: { status: 'in-transit' },
      });
      assert.equal(statusRes.status, 403);

      const hubRes = await api(`/api/v1/hubs/${activeHub._id}`, {
        method: 'PATCH',
        token: customerToken,
        body: { isOperational: false },
      });
      assert.equal(hubRes.status, 403);
    });
  });

  describe('Customer Workflow Integration', () => {
    it('allows customer to view own parcels and blocks cancelling another customer parcel', async () => {
      const myRes = await api('/api/v1/parcels/my', { token: customerToken });
      assert.equal(myRes.status, 200);
      assert.equal(myRes.body.data.parcels.length, 2);

      const otherMyRes = await api('/api/v1/parcels/my', { token: otherCustomerToken });
      assert.equal(otherMyRes.status, 200);
      assert.equal(otherMyRes.body.data.parcels.length, 0);

      const hijackCancel = await api(`/api/v1/parcels/${bookedParcel._id}/cancel`, {
        method: 'PATCH',
        token: otherCustomerToken,
      });
      assert.equal(hijackCancel.status, 403);
    });
  });

  describe('Agent Parcel Management & Status Transitions', () => {
    it('allows agent to list all parcels with populated customer and hub info', async () => {
      const res = await api('/api/v1/parcels', { token: agentToken });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.parcels.length, 2);
      const first = res.body.data.parcels[0];
      assert.ok(first.customerId.name);
      assert.ok(first.customerId.email);
      assert.equal(first.customerId.password, undefined);
      assert.ok(first.originHubId.name);
    });

    it('rejects skipping status (booked -> delivered)', async () => {
      const res = await api(`/api/v1/parcels/${bookedParcel._id}/status`, {
        method: 'PATCH',
        token: agentToken,
        body: { status: 'delivered' },
      });
      assert.equal(res.status, 400);
    });

    it('rejects updating cancelled parcel (cancelled -> in-transit and cancelled -> booked)', async () => {
      const res1 = await api(`/api/v1/parcels/${cancelledParcel._id}/status`, {
        method: 'PATCH',
        token: agentToken,
        body: { status: 'in-transit' },
      });
      assert.equal(res1.status, 400);

      const res2 = await api(`/api/v1/parcels/${cancelledParcel._id}/status`, {
        method: 'PATCH',
        token: agentToken,
        body: { status: 'booked' },
      });
      assert.equal(res2.status, 400);
    });

    it('transitions parcel through booked -> in-transit -> out-for-delivery -> delivered and rejects further or backward updates', async () => {
      const step1 = await api(`/api/v1/parcels/${bookedParcel._id}/status`, {
        method: 'PATCH',
        token: agentToken,
        body: { status: 'in-transit', charge: 1, destinationCity: 'Tampered' },
      });
      assert.equal(step1.status, 200);
      assert.equal(step1.body.data.parcel.status, 'in-transit');
      assert.equal(step1.body.data.parcel.charge, 150);
      assert.equal(step1.body.data.parcel.destinationCity, 'Mumbai');

      const backward = await api(`/api/v1/parcels/${bookedParcel._id}/status`, {
        method: 'PATCH',
        token: agentToken,
        body: { status: 'booked' },
      });
      assert.equal(backward.status, 400);

      const step2 = await api(`/api/v1/parcels/${bookedParcel._id}/status`, {
        method: 'PATCH',
        token: agentToken,
        body: { status: 'out-for-delivery' },
      });
      assert.equal(step2.status, 200);
      assert.equal(step2.body.data.parcel.status, 'out-for-delivery');

      const step3 = await api(`/api/v1/parcels/${bookedParcel._id}/status`, {
        method: 'PATCH',
        token: agentToken,
        body: { status: 'delivered' },
      });
      assert.equal(step3.status, 200);
      assert.equal(step3.body.data.parcel.status, 'delivered');

      const afterDelivered = await api(`/api/v1/parcels/${bookedParcel._id}/status`, {
        method: 'PATCH',
        token: agentToken,
        body: { status: 'in-transit' },
      });
      assert.equal(afterDelivered.status, 400);
    });

    it('returns 400 for invalid parcel ID and 404 for non-existent parcel ID', async () => {
      const invalidIdRes = await api('/api/v1/parcels/not-an-object-id/status', {
        method: 'PATCH',
        token: agentToken,
        body: { status: 'in-transit' },
      });
      assert.equal(invalidIdRes.status, 400);

      const missingId = new mongoose.Types.ObjectId().toString();
      const missingRes = await api(`/api/v1/parcels/${missingId}/status`, {
        method: 'PATCH',
        token: agentToken,
        body: { status: 'in-transit' },
      });
      assert.equal(missingRes.status, 404);
    });
  });

  describe('Hub Management & Cache Integration', () => {
    it('serves MISS then HIT from hub cache, invalidates on PATCH, and prevents booking with inactive hub', async () => {
      hubCache.flushAll();

      const missRes = await api('/api/v1/hubs');
      assert.equal(missRes.status, 200);
      assert.equal(missRes.headers.get('x-cache'), 'MISS');

      const hitRes = await api('/api/v1/hubs');
      assert.equal(hitRes.status, 200);
      assert.equal(hitRes.headers.get('x-cache'), 'HIT');

      const deactivateRes = await api(`/api/v1/hubs/${activeHub._id}`, {
        method: 'PATCH',
        token: agentToken,
        body: { isOperational: false },
      });
      assert.equal(deactivateRes.status, 200);
      assert.equal(deactivateRes.body.data.hub.isOperational, false);

      const afterUpdateRes = await api('/api/v1/hubs');
      assert.equal(afterUpdateRes.status, 200);
      assert.equal(afterUpdateRes.headers.get('x-cache'), 'MISS');
      const updatedHub = afterUpdateRes.body.data.hubs.find((h) => h._id === activeHub._id.toString());
      assert.equal(updatedHub.isOperational, false);

      const inactiveBookRes = await api('/api/v1/parcels', {
        method: 'POST',
        token: customerToken,
        body: {
          originHubId: activeHub._id.toString(),
          destinationCity: 'Delhi',
          weightKg: 2,
          serviceType: 'standard',
        },
      });
      assert.equal(inactiveBookRes.status, 400);

      const activateRes = await api(`/api/v1/hubs/${inactiveHub._id}`, {
        method: 'PATCH',
        token: agentToken,
        body: { isOperational: true },
      });
      assert.equal(activateRes.status, 200);
      assert.equal(activateRes.body.data.hub.isOperational, true);
    });

    it('validates hub ID and request body on PATCH /api/v1/hubs/:id', async () => {
      const badBodyRes = await api(`/api/v1/hubs/${activeHub._id}`, {
        method: 'PATCH',
        token: agentToken,
        body: { isOperational: 'nope' },
      });
      assert.equal(badBodyRes.status, 400);

      const emptyBodyRes = await api(`/api/v1/hubs/${activeHub._id}`, {
        method: 'PATCH',
        token: agentToken,
        body: {},
      });
      assert.equal(emptyBodyRes.status, 400);

      const invalidIdRes = await api('/api/v1/hubs/bad-hub-id', {
        method: 'PATCH',
        token: agentToken,
        body: { isOperational: true },
      });
      assert.equal(invalidIdRes.status, 400);

      const missingId = new mongoose.Types.ObjectId().toString();
      const missingRes = await api(`/api/v1/hubs/${missingId}`, {
        method: 'PATCH',
        token: agentToken,
        body: { isOperational: true },
      });
      assert.equal(missingRes.status, 404);
    });

    it('allows agent to add and remove a hub, invalidates cache, blocks customer access, and protects hubs in use', async () => {
      // Customer cannot add or remove hubs
      const custAdd = await api('/api/v1/hubs', {
        method: 'POST',
        token: customerToken,
        body: { name: 'Rajkot Hub', city: 'Rajkot', pincode: '360001' },
      });
      assert.equal(custAdd.status, 403);

      const custDel = await api(`/api/v1/hubs/${inactiveHub._id}`, {
        method: 'DELETE',
        token: customerToken,
      });
      assert.equal(custDel.status, 403);

      // Invalid payload rejected
      const badCreate = await api('/api/v1/hubs', {
        method: 'POST',
        token: agentToken,
        body: { name: 'Bad Hub', city: 'Rajkot', pincode: '123' },
      });
      assert.equal(badCreate.status, 400);

      // Prime cache first
      await api('/api/v1/hubs');
      const hitBefore = await api('/api/v1/hubs');
      assert.equal(hitBefore.headers.get('x-cache'), 'HIT');

      // Agent creates hub
      const createdRes = await api('/api/v1/hubs', {
        method: 'POST',
        token: agentToken,
        body: { name: 'Rajkot Hub', city: 'Rajkot', pincode: '360001', isOperational: true },
      });
      assert.equal(createdRes.status, 201);
      const newHubId = createdRes.body.data.hub._id;

      // Duplicate hub name rejected
      const dupRes = await api('/api/v1/hubs', {
        method: 'POST',
        token: agentToken,
        body: { name: 'Rajkot Hub', city: 'Rajkot', pincode: '360001' },
      });
      assert.equal(dupRes.status, 409);

      // Cache invalidated after create
      const afterCreate = await api('/api/v1/hubs');
      assert.equal(afterCreate.headers.get('x-cache'), 'MISS');
      assert.ok(afterCreate.body.data.hubs.some((h) => h._id === newHubId));

      // Cannot delete hub referenced by existing parcels
      const inUseDel = await api(`/api/v1/hubs/${activeHub._id}`, {
        method: 'DELETE',
        token: agentToken,
      });
      assert.equal(inUseDel.status, 409);

      // Invalid/missing IDs on DELETE
      const badDelId = await api('/api/v1/hubs/not-valid-id', { method: 'DELETE', token: agentToken });
      assert.equal(badDelId.status, 400);
      const missingDelId = await api(`/api/v1/hubs/${new mongoose.Types.ObjectId().toString()}`, {
        method: 'DELETE',
        token: agentToken,
      });
      assert.equal(missingDelId.status, 404);

      // Agent removes unused hub and invalidates cache
      const delRes = await api(`/api/v1/hubs/${newHubId}`, {
        method: 'DELETE',
        token: agentToken,
      });
      assert.equal(delRes.status, 200);

      const afterDelete = await api('/api/v1/hubs');
      assert.equal(afterDelete.headers.get('x-cache'), 'MISS');
      assert.ok(!afterDelete.body.data.hubs.some((h) => h._id === newHubId));
    });
  });
});
