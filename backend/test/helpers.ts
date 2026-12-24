import mongoose from 'mongoose';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app';
import type { Realtime } from '../src/realtime';

export const TEST_DB = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/todo-collab-test';

export interface RecordedEvent { to: string; event: string; payload: unknown }

/** Records every realtime event so tests can assert on live updates. */
export function makeRecorder() {
  const events: RecordedEvent[] = [];
  const realtime: Realtime = {
    toWorkspace: (room, event, payload) => { events.push({ to: `workspace:${room}`, event, payload }); },
    toUser: (room, event, payload) => { events.push({ to: `user:${room}`, event, payload }); },
    removeUserFromWorkspace: (userId, workspaceId) => { events.push({ to: `user:${userId}`, event: 'kicked', payload: workspaceId }); },
  };
  return { events, realtime, clear: () => { events.splice(0); } };
}

export async function connectDb() {
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}

export async function setup() {
  await connectDb();
  const recorder = makeRecorder();
  const app = createApp({ realtime: recorder.realtime });
  return { app, recorder, api: request(app) };
}

export async function teardown() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

export interface TestUser {
  accessToken: string;
  user: { id: string; name: string; email: string };
  auth: { Authorization: string };
  cookie: string;
}

let counter = 0;
export async function registerUser(app: Express, name = 'User'): Promise<TestUser> {
  counter += 1;
  const res = await request(app).post('/api/auth/register')
    .send({ name: `${name}${counter}`, email: `${name.toLowerCase()}${counter}@example.com`, password: 'secret123' })
    .expect(201);
  return {
    ...res.body,
    auth: { Authorization: `Bearer ${res.body.accessToken}` },
    cookie: refreshCookieFrom(res.headers['set-cookie']),
  };
}

/** Pulls "tb_refresh=..." out of a Set-Cookie header. */
export function refreshCookieFrom(header: string | string[] | undefined): string {
  const list = Array.isArray(header) ? header : header ? [header] : [];
  const found = list.find((c) => c.startsWith('tb_refresh='));
  return found ? found.split(';')[0] : '';
}
