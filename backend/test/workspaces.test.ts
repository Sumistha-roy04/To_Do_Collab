import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Express } from 'express';
import type request from 'supertest';
import { setup, teardown, registerUser, type TestUser, type makeRecorder } from './helpers';

describe('workspaces', () => {
  let app: Express; let api: ReturnType<typeof request>; let realtime: ReturnType<typeof makeRecorder>;
  let owner: TestUser; let friend: TestUser; let stranger: TestUser; let ws: any;

  before(async () => {
    ({ app, api, recorder: realtime } = await setup());
    owner = await registerUser(app, 'Owner');
    friend = await registerUser(app, 'Friend');
    stranger = await registerUser(app, 'Stranger');
  });
  after(teardown);

  it('creates a workspace with the creator as owner and an invite code', async () => {
    const res = await api.post('/api/workspaces').set(owner.auth).send({ name: 'Study Group' }).expect(201);
    ws = res.body;
    assert.match(ws.inviteCode, /^STUD-[A-Z0-9]{4}$/);
    assert.equal(ws.members.length, 1);
    assert.equal(ws.members[0].role, 'owner');
    assert.equal(ws.members[0].user.id, owner.user.id);
    assert.equal(ws._id, undefined, 'mongo internals are hidden');
  });

  it('requires a name', async () => {
    await api.post('/api/workspaces').set(owner.auth).send({ name: '  ' }).expect(400);
  });

  it('lets a friend join with the invite code (any case) and notifies the owner', async () => {
    realtime.clear();
    const res = await api.post('/api/workspaces/join').set(friend.auth)
      .send({ inviteCode: ws.inviteCode.toLowerCase() }).expect(200);
    assert.equal(res.body.members.length, 2);
    assert.ok(realtime.events.some((e: any) => e.event === 'member-joined' && e.to === `workspace:${ws.id}`));
    assert.ok(realtime.events.some((e: any) => e.event === 'notification' && e.to === `user:${owner.user.id}`));

    await api.post('/api/workspaces/join').set(friend.auth).send({ inviteCode: ws.inviteCode }).expect(400);
    await api.post('/api/workspaces/join').set(friend.auth).send({ inviteCode: 'NOPE-0000' }).expect(404);
  });

  it('lists only workspaces the user belongs to', async () => {
    const mine = await api.get('/api/workspaces').set(friend.auth).expect(200);
    assert.deepEqual(mine.body.map((w: any) => w.id), [ws.id]);
    const theirs = await api.get('/api/workspaces').set(stranger.auth).expect(200);
    assert.equal(theirs.body.length, 0);
  });

  it('hides a workspace from non-members', async () => {
    await api.get(`/api/workspaces/${ws.id}`).set(stranger.auth).expect(403);
    await api.get('/api/workspaces/does-not-exist').set(owner.auth).expect(404);
  });

  it('allows only the owner to rename or regenerate the code', async () => {
    await api.put(`/api/workspaces/${ws.id}`).set(friend.auth).send({ name: 'Hacked' }).expect(403);
    const res = await api.put(`/api/workspaces/${ws.id}`).set(owner.auth).send({ name: 'Exam Prep' }).expect(200);
    assert.equal(res.body.name, 'Exam Prep');

    await api.post(`/api/workspaces/${ws.id}/regenerate-code`).set(friend.auth).expect(403);
    const code = await api.post(`/api/workspaces/${ws.id}/regenerate-code`).set(owner.auth).expect(200);
    assert.notEqual(code.body.inviteCode, ws.inviteCode);
  });

  it('removes a member, notifies them and cuts their live updates', async () => {
    realtime.clear();
    await api.delete(`/api/workspaces/${ws.id}/members/${friend.user.id}`).set(friend.auth).expect(403);
    await api.delete(`/api/workspaces/${ws.id}/members/${owner.user.id}`).set(owner.auth).expect(400);
    await api.delete(`/api/workspaces/${ws.id}/members/${stranger.user.id}`).set(owner.auth).expect(404);
    await api.delete(`/api/workspaces/${ws.id}/members/${friend.user.id}`).set(owner.auth).expect(200);

    assert.ok(realtime.events.some((e: any) => e.event === 'kicked' && e.to === `user:${friend.user.id}`));
    await api.get(`/api/workspaces/${ws.id}`).set(friend.auth).expect(403);
    const notifs = await api.get('/api/notifications').set(friend.auth).expect(200);
    assert.ok(notifs.body.some((n: any) => n.type === 'member_removed'));
  });

  it('deletes a workspace with its tasks and activity (owner only)', async () => {
    await api.post('/api/tasks').set(owner.auth).send({ workspaceId: ws.id, title: 'Revise DBMS' }).expect(201);
    await api.delete(`/api/workspaces/${ws.id}`).set(stranger.auth).expect(403);
    await api.delete(`/api/workspaces/${ws.id}`).set(owner.auth).expect(200);
    await api.get(`/api/workspaces/${ws.id}`).set(owner.auth).expect(404);
    await api.get(`/api/tasks/workspace/${ws.id}`).set(owner.auth).expect(404);
  });
});
