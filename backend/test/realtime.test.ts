import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { io as connect, type Socket } from 'socket.io-client';
import type { Express } from 'express';
import { connectDb, teardown, registerUser, type TestUser } from './helpers';
import { createApp } from '../src/app';
import { attachRealtime, type RealtimeServer } from '../src/socket';
import { memoryPresence } from '../src/presence';

const REDIS_URL = process.env.REDIS_URL_TEST || '';

interface Node { app: Express; server: http.Server; realtime: RealtimeServer; url: string }

async function startNode(redisUrl = ''): Promise<Node> {
  const app = createApp();
  const server = http.createServer(app);
  const realtime = await attachRealtime(server, { redisUrl });
  app.locals.realtime = realtime;
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  return { app, server, realtime, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

async function stopNode(node: Node) {
  await node.realtime.close();
  await new Promise((resolve) => { node.server.close(resolve); });
}

const sockets: Socket[] = [];
function socketFor(node: Node, user: TestUser): Promise<Socket> {
  const s = connect(node.url, { auth: { token: user.accessToken }, transports: ['websocket'], forceNew: true });
  sockets.push(s);
  return new Promise((resolve, reject) => {
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

const nextEvent = <T>(s: Socket, event: string, ms = 3000) => new Promise<T>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), ms);
  s.once(event, (payload: T) => { clearTimeout(timer); resolve(payload); });
});

const noEvent = (s: Socket, event: string, ms = 400) => new Promise<void>((resolve, reject) => {
  const handler = () => reject(new Error(`unexpected ${event}`));
  s.once(event, handler);
  setTimeout(() => { s.off(event, handler); resolve(); }, ms);
});

async function joinRoom(s: Socket, workspaceId: string) {
  const presence = nextEvent<{ onlineUsers: string[] }>(s, 'workspace-presence');
  s.emit('join-workspace', workspaceId);
  return presence;
}

describe('presence store (memory)', () => {
  it('counts connections per user', async () => {
    const p = memoryPresence();
    assert.equal(await p.connect('a'), true);
    assert.equal(await p.connect('a'), false, 'second tab');
    assert.deepEqual(await p.onlineAmong(['a', 'b']), ['a']);
    assert.equal(await p.disconnect('a'), false);
    assert.equal(await p.disconnect('a'), true, 'last tab closed');
    assert.deepEqual(await p.onlineAmong(['a']), []);
  });
});

describe('Socket.IO on a single server', () => {
  let node: Node; let alice: TestUser; let bob: TestUser; let eve: TestUser; let wsId: string;

  before(async () => {
    await connectDb();
    node = await startNode();
    alice = await registerUser(node.app, 'Alice');
    bob = await registerUser(node.app, 'Bob');
    eve = await registerUser(node.app, 'Eve');
    const ws = await request(node.app).post('/api/workspaces').set(alice.auth).send({ name: 'Live' }).expect(201);
    wsId = ws.body.id;
    await request(node.app).post('/api/workspaces/join').set(bob.auth).send({ inviteCode: ws.body.inviteCode }).expect(200);
  });
  after(async () => {
    sockets.splice(0).forEach((s) => s.close());
    await stopNode(node);
    await teardown();
  });

  it('refuses a connection without a valid access token', async () => {
    const s = connect(node.url, { auth: { token: 'nope' }, transports: ['websocket'], forceNew: true });
    sockets.push(s);
    const err = await new Promise<Error>((resolve) => { s.on('connect_error', resolve); });
    assert.equal(err.message, 'unauthorized');
  });

  it("pushes a member's new task to the other members", async () => {
    const a = await socketFor(node, alice);
    const b = await socketFor(node, bob);
    await joinRoom(a, wsId);
    const presence = await joinRoom(b, wsId);
    assert.deepEqual(presence.onlineUsers.sort(), [alice.user.id, bob.user.id].sort());

    const created = nextEvent<{ title: string; user: { id: string } }>(b, 'task-created');
    await request(node.app).post('/api/tasks').set(alice.auth).send({ workspaceId: wsId, title: 'Ship it' }).expect(201);
    const task = await created;
    assert.equal(task.title, 'Ship it');
    assert.equal(task.user.id, alice.user.id);
  });

  it("does not let a non-member join a workspace's room", async () => {
    const e = await socketFor(node, eve);
    e.emit('join-workspace', wsId);
    const silent = noEvent(e, 'task-created');
    await request(node.app).post('/api/tasks').set(alice.auth).send({ workspaceId: wsId, title: 'Secret' }).expect(201);
    await silent;
  });

  it('stops live updates for a member as soon as they are removed', async () => {
    const b = sockets[2];
    const removed = nextEvent(b, 'notification');
    await request(node.app).delete(`/api/workspaces/${wsId}/members/${bob.user.id}`).set(alice.auth).expect(200);
    await removed;
    const silent = noEvent(b, 'task-created');
    await request(node.app).post('/api/tasks').set(alice.auth).send({ workspaceId: wsId, title: 'After removal' }).expect(201);
    await silent;
  });
});

describe('Socket.IO across two servers with the Redis adapter', { skip: !REDIS_URL && 'set REDIS_URL_TEST to run' }, () => {
  let n1: Node; let n2: Node; let alice: TestUser; let bob: TestUser; let wsId: string;

  before(async () => {
    await connectDb();
    n1 = await startNode(REDIS_URL);
    n2 = await startNode(REDIS_URL);
    alice = await registerUser(n1.app, 'Alice');
    bob = await registerUser(n1.app, 'Bob');
    const ws = await request(n1.app).post('/api/workspaces').set(alice.auth).send({ name: 'Scaled' }).expect(201);
    wsId = ws.body.id;
    await request(n1.app).post('/api/workspaces/join').set(bob.auth).send({ inviteCode: ws.body.inviteCode }).expect(200);
  });
  after(async () => {
    sockets.splice(0).forEach((s) => s.close());
    await stopNode(n1);
    await stopNode(n2);
    await teardown();
  });

  it('delivers an update made on server 1 to a user connected to server 2', async () => {
    const a = await socketFor(n1, alice);
    const b = await socketFor(n2, bob);
    await joinRoom(a, wsId);
    const presence = await joinRoom(b, wsId);
    assert.deepEqual(presence.onlineUsers.sort(), [alice.user.id, bob.user.id].sort(), 'presence is shared');

    const created = nextEvent<{ title: string }>(b, 'task-created');
    await request(n1.app).post('/api/tasks').set(alice.auth).send({ workspaceId: wsId, title: 'Cross-node' }).expect(201);
    assert.equal((await created).title, 'Cross-node');
  });

  it('removes a kicked member from the room on every server', async () => {
    const b = sockets[1];
    await request(n1.app).delete(`/api/workspaces/${wsId}/members/${bob.user.id}`).set(alice.auth).expect(200);
    await new Promise((r) => setTimeout(r, 200));
    const silent = noEvent(b, 'task-created');
    await request(n1.app).post('/api/tasks').set(alice.auth).send({ workspaceId: wsId, title: 'Hidden' }).expect(201);
    await silent;
  });
});
