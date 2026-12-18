const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { setup, teardown, registerUser } = require('./helpers');

describe('auth', () => {
  let api;
  before(async () => { ({ api } = await setup()); });
  after(teardown);

  it('registers a user and never returns the password hash', async () => {
    const res = await api.post('/api/auth/register')
      .send({ name: 'Asha', email: '  Asha@Example.com ', password: 'secret123' })
      .expect(201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'asha@example.com');
    assert.equal(res.body.user.password, undefined);
  });

  it('issues tokens that expire', async () => {
    const { token } = await registerUser(api);
    const { exp, iat } = jwt.decode(token);
    assert.ok(exp > iat, 'token has an expiry');
  });

  it('rejects duplicate emails regardless of case', async () => {
    await api.post('/api/auth/register')
      .send({ name: 'Dup', email: 'ASHA@example.com', password: 'secret123' })
      .expect(400);
  });

  it('validates input', async () => {
    await api.post('/api/auth/register').send({ name: 'x', email: 'bad', password: 'secret123' }).expect(400);
    await api.post('/api/auth/register').send({ name: 'x', email: 'a@b.co', password: '123' }).expect(400);
    await api.post('/api/auth/register').send({ email: 'a@b.co', password: 'secret123' }).expect(400);
    await api.post('/api/auth/login').send({ email: { $ne: null }, password: 'x' }).expect(400);
  });

  it('logs in with any email casing and rejects a wrong password', async () => {
    const ok = await api.post('/api/auth/login').send({ email: 'asha@EXAMPLE.com', password: 'secret123' }).expect(200);
    assert.equal(ok.body.user.name, 'Asha');
    await api.post('/api/auth/login').send({ email: 'asha@example.com', password: 'wrong-pass' }).expect(400);
    await api.post('/api/auth/login').send({ email: 'nobody@example.com', password: 'secret123' }).expect(400);
  });

  it('protects /me and accepts a valid token', async () => {
    await api.get('/api/auth/me').expect(401);
    await api.get('/api/auth/me').set('Authorization', 'Bearer not-a-token').expect(401);
    const u = await registerUser(api);
    const me = await api.get('/api/auth/me').set(u.auth).expect(200);
    assert.equal(me.body.id, u.user.id);
  });

  it('updates the profile and validates the avatar', async () => {
    const u = await registerUser(api);
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const res = await api.put('/api/auth/profile').set(u.auth).send({ name: 'New Name', bio: 'hi', avatar: png }).expect(200);
    assert.equal(res.body.name, 'New Name');
    assert.equal(res.body.avatar, png);

    await api.put('/api/auth/profile').set(u.auth).send({ avatar: 'javascript:alert(1)' }).expect(400);
    await api.put('/api/auth/profile').set(u.auth).send({ name: '   ' }).expect(400);
    const cleared = await api.put('/api/auth/profile').set(u.auth).send({ avatar: null }).expect(200);
    assert.equal(cleared.body.avatar, null);
  });

  it('answers bad JSON with 400 instead of crashing', async () => {
    await api.post('/api/auth/login').set('Content-Type', 'application/json').send('{bad').expect(400);
  });
});
