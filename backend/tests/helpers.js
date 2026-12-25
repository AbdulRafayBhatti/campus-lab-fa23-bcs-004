process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');

let mongod;

async function startDb() {
  // Set MONGOMS_SYSTEM_BINARY to a local mongod if the binary download is blocked.
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
}

async function stopDb() {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
}

async function clearDb() {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}

// Creates a user directly in the DB (any role) and logs in through the real endpoint.
async function loginAs(role, email = `${role}@test.com`) {
  await User.create({ name: `${role} user`, email, password: 'Password123', role });
  const res = await request(app).post('/api/auth/login').send({ email, password: 'Password123' });
  return { token: res.body.data.token, user: res.body.data.user };
}

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { app, request, startDb, stopDb, clearDb, loginAs, bearer };
