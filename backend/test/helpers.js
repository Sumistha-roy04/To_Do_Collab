const mongoose = require('mongoose');
const request = require('supertest');
const { createApp } = require('../src/app');

const TEST_DB = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/todo-collab-test';

// Records every realtime event so tests can assert on live updates.
const makeRecorder = () => {
  const events = [];
  return {
    events,
    toWorkspace: (room, event, payload) => events.push({ to: `workspace:${room}`, event, payload }),
    toUser: (room, event, payload) => events.push({ to: `user:${room}`, event, payload }),
    removeUserFromWorkspace: (userId, workspaceId) => events.push({ to: `user:${userId}`, event: 'kicked', payload: workspaceId }),
    clear: () => events.splice(0),
  };
};

async function setup() {
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  const realtime = makeRecorder();
  const app = createApp({ realtime });
  return { app, realtime, api: request(app) };
}

async function teardown() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

let counter = 0;
async function registerUser(api, name = 'User') {
  counter += 1;
  const res = await api.post('/api/auth/register')
    .send({ name: `${name}${counter}`, email: `${name.toLowerCase()}${counter}@example.com`, password: 'secret123' })
    .expect(201);
  return { ...res.body, auth: { Authorization: `Bearer ${res.body.token}` } };
}

module.exports = { setup, teardown, registerUser };
