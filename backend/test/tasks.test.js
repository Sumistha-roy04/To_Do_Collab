const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, registerUser } = require('./helpers');

describe('tasks', () => {
  let api; let realtime; let me; let friend; let stranger; let ws; let task;

  before(async () => {
    ({ api, realtime } = await setup());
    me = await registerUser(api, 'Me');
    friend = await registerUser(api, 'Friend');
    stranger = await registerUser(api, 'Stranger');
    ws = (await api.post('/api/workspaces').set(me.auth).send({ name: 'Flat chores' })).body;
    await api.post('/api/workspaces/join').set(friend.auth).send({ inviteCode: ws.inviteCode }).expect(200);
  });
  after(teardown);

  it('creates a task with defaults and broadcasts it', async () => {
    realtime.clear();
    const res = await api.post('/api/tasks').set(me.auth)
      .send({ workspaceId: ws.id, title: '  Buy groceries ', dueDate: '2026-12-24' })
      .expect(201);
    task = res.body;
    assert.equal(task.title, 'Buy groceries');
    assert.equal(task.priority, 'medium');
    assert.equal(task.completed, false);
    assert.equal(task.user.id, me.user.id);
    assert.deepEqual(realtime.events.map((e) => e.event), ['task-created', 'task-history-update']);
  });

  it('validates task fields', async () => {
    const bad = [
      { workspaceId: ws.id },
      { workspaceId: ws.id, title: '' },
      { workspaceId: ws.id, title: 'x', priority: 'urgent' },
      { workspaceId: ws.id, title: 'x', dueDate: '24/12/2026' },
      { title: 'no workspace' },
    ];
    for (const body of bad) {
      // eslint-disable-next-line no-await-in-loop
      await api.post('/api/tasks').set(me.auth).send(body).expect(400);
    }
  });

  it('only lets members add or read tasks', async () => {
    await api.post('/api/tasks').set(stranger.auth).send({ workspaceId: ws.id, title: 'sneaky' }).expect(403);
    await api.get(`/api/tasks/workspace/${ws.id}`).set(stranger.auth).expect(403);
    const list = await api.get(`/api/tasks/workspace/${ws.id}`).set(friend.auth).expect(200);
    assert.equal(list.body.length, 1);
    assert.equal(list.body[0].user.name, me.user.name);
  });

  it('lets friends see but not change my tasks', async () => {
    await api.put(`/api/tasks/${task.id}`).set(friend.auth).send({ title: 'mine now' }).expect(403);
    await api.patch(`/api/tasks/${task.id}/toggle`).set(friend.auth).expect(403);
    await api.delete(`/api/tasks/${task.id}`).set(friend.auth).expect(403);
  });

  it('edits and toggles my own task, logging activity', async () => {
    const edited = await api.put(`/api/tasks/${task.id}`).set(me.auth)
      .send({ priority: 'high', dueDate: null }).expect(200);
    assert.equal(edited.body.priority, 'high');
    assert.equal(edited.body.dueDate, null);
    assert.equal(edited.body.title, 'Buy groceries', 'untouched fields stay');

    const done = await api.patch(`/api/tasks/${task.id}/toggle`).set(me.auth).expect(200);
    assert.equal(done.body.completed, true);
    const undone = await api.patch(`/api/tasks/${task.id}/toggle`).set(me.auth).expect(200);
    assert.equal(undone.body.completed, false);

    const log = await api.get(`/api/activity/${ws.id}`).set(friend.auth).expect(200);
    assert.deepEqual(log.body.map((a) => a.action).sort(), ['completed', 'created', 'uncompleted', 'updated']);
    await api.get(`/api/activity/${ws.id}`).set(stranger.auth).expect(403);
  });

  it('deletes my task', async () => {
    await api.delete(`/api/tasks/${task.id}`).set(me.auth).expect(200);
    await api.delete(`/api/tasks/${task.id}`).set(me.auth).expect(404);
    const list = await api.get(`/api/tasks/workspace/${ws.id}`).set(me.auth).expect(200);
    assert.equal(list.body.length, 0);
  });
});

describe('notifications and misc', () => {
  let api; let owner; let friend;
  before(async () => {
    ({ api } = await setup());
    owner = await registerUser(api, 'Owner');
    friend = await registerUser(api, 'Friend');
    const ws = (await api.post('/api/workspaces').set(owner.auth).send({ name: 'Team' })).body;
    await api.post('/api/workspaces/join').set(friend.auth).send({ inviteCode: ws.inviteCode });
  });
  after(teardown);

  it('marks notifications read, one or all', async () => {
    const list = await api.get('/api/notifications').set(owner.auth).expect(200);
    assert.equal(list.body.length, 1);
    assert.equal(list.body[0].read, false);
    await api.patch(`/api/notifications/${list.body[0].id}/read`).set(friend.auth).expect(200);
    const still = await api.get('/api/notifications').set(owner.auth);
    assert.equal(still.body[0].read, false, "another user can't mark my notifications");
    await api.patch('/api/notifications/read-all').set(owner.auth).expect(200);
    const after2 = await api.get('/api/notifications').set(owner.auth);
    assert.equal(after2.body[0].read, true);
  });

  it('reports health and 404s unknown API routes', async () => {
    const health = await api.get('/api/health').expect(200);
    assert.equal(health.body.db, 'up');
    await api.get('/api/nope').expect(404);
  });
});
