import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import type { Express } from 'express';
import { setup, teardown, registerUser, refreshCookieFrom } from './helpers';
import { config } from '../src/config';

const CSRF = { 'x-taskboard-csrf': '1' };

describe('auth: register, login, profile', () => {
  let app: Express;
  let api: ReturnType<typeof request>;
  before(async () => { ({ app, api } = await setup()); });
  after(teardown);

  it('registers a user, sets an httpOnly refresh cookie and hides the password hash', async () => {
    const res = await api.post('/api/auth/register')
      .send({ name: 'Asha', email: '  Asha@Example.com ', password: 'secret123' })
      .expect(201);
    assert.ok(res.body.accessToken);
    assert.equal(res.body.user.email, 'asha@example.com');
    assert.equal(res.body.user.password, undefined);

    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('tb_refresh='));
    assert.ok(cookie, 'refresh cookie set');
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Path=\/api\/auth/);
  });

  it('issues short lived access tokens', async () => {
    const { accessToken } = await registerUser(app);
    const { exp, iat, typ } = jwt.decode(accessToken) as jwt.JwtPayload;
    assert.equal(typ, 'access');
    assert.ok(exp! - iat! <= 60 * 60, 'expires within an hour');
  });

  it('rejects a token that is not an access token', async () => {
    const forged = jwt.sign({ sub: 'someone', typ: 'refresh' }, config.jwtSecret);
    await api.get('/api/auth/me').set('Authorization', `Bearer ${forged}`).expect(401);
    const legacy = jwt.sign({ userId: 'someone' }, config.jwtSecret);
    await api.get('/api/auth/me').set('Authorization', `Bearer ${legacy}`).expect(401);
  });

  it('rejects duplicate emails regardless of case', async () => {
    await api.post('/api/auth/register').send({ name: 'Dup', email: 'ASHA@example.com', password: 'secret123' }).expect(400);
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
    assert.ok(refreshCookieFrom(ok.headers['set-cookie']));
    await api.post('/api/auth/login').send({ email: 'asha@example.com', password: 'wrong-pass' }).expect(400);
    await api.post('/api/auth/login').send({ email: 'nobody@example.com', password: 'secret123' }).expect(400);
  });

  it('protects /me and accepts a valid token', async () => {
    await api.get('/api/auth/me').expect(401);
    await api.get('/api/auth/me').set('Authorization', 'Bearer not-a-token').expect(401);
    const u = await registerUser(app);
    const me = await api.get('/api/auth/me').set(u.auth).expect(200);
    assert.equal(me.body.id, u.user.id);
  });

  it('updates the profile and validates the avatar', async () => {
    const u = await registerUser(app);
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

describe('auth: refresh token rotation', () => {
  let app: Express;
  let api: ReturnType<typeof request>;
  before(async () => { ({ app, api } = await setup()); });
  after(teardown);

  it('refreshes with the cookie and rotates it', async () => {
    const u = await registerUser(app);
    const res = await api.post('/api/auth/refresh').set(CSRF).set('Cookie', u.cookie).expect(200);
    assert.ok(res.body.accessToken);
    assert.equal(res.body.user.id, u.user.id);
    const next = refreshCookieFrom(res.headers['set-cookie']);
    assert.ok(next && next !== u.cookie, 'a new refresh token was issued');
    await api.get('/api/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
  });

  it('needs the CSRF header and a cookie', async () => {
    const u = await registerUser(app);
    await api.post('/api/auth/refresh').set('Cookie', u.cookie).expect(403);
    await api.post('/api/auth/refresh').set(CSRF).expect(401);
    await api.post('/api/auth/refresh').set(CSRF).set('Cookie', 'tb_refresh=made-up').expect(401);
  });

  it('detects reuse of an old refresh token and ends the whole session', async () => {
    const u = await registerUser(app);
    const first = await api.post('/api/auth/refresh').set(CSRF).set('Cookie', u.cookie).expect(200);
    const second = refreshCookieFrom(first.headers['set-cookie']);

    // An attacker replays the original (already rotated) token...
    await api.post('/api/auth/refresh').set(CSRF).set('Cookie', u.cookie).expect(401);
    // ...so the legitimate latest token is revoked too.
    await api.post('/api/auth/refresh').set(CSRF).set('Cookie', second).expect(401);
  });

  it('logout revokes the session and clears the cookie', async () => {
    const u = await registerUser(app);
    const out = await api.post('/api/auth/logout').set(CSRF).set('Cookie', u.cookie).expect(200);
    assert.match(String(out.headers['set-cookie']), /tb_refresh=;/);
    await api.post('/api/auth/refresh').set(CSRF).set('Cookie', u.cookie).expect(401);
  });

  it('logout-all ends every session of the user', async () => {
    const u = await registerUser(app);
    const other = await api.post('/api/auth/login').send({ email: u.user.email, password: 'secret123' }).expect(200);
    await api.post('/api/auth/logout-all').set(u.auth).expect(200);
    await api.post('/api/auth/refresh').set(CSRF).set('Cookie', u.cookie).expect(401);
    await api.post('/api/auth/refresh').set(CSRF).set('Cookie', refreshCookieFrom(other.headers['set-cookie'])).expect(401);
  });
});

describe('observability', () => {
  let api: ReturnType<typeof request>;
  before(async () => { ({ api } = await setup()); });
  after(teardown);

  it('tags every response with a request id and reuses an incoming one', async () => {
    const res = await api.get('/api/health').expect(200);
    assert.match(String(res.headers['x-request-id']), /^[0-9a-f-]{36}$/);
    const echoed = await api.get('/api/health').set('X-Request-Id', 'trace-123').expect(200);
    assert.equal(echoed.headers['x-request-id'], 'trace-123');
  });

  it('allows credentialed CORS for local development origins', async () => {
    const res = await api.get('/api/health').set('Origin', 'http://localhost:5173').expect(200);
    assert.equal(res.headers['access-control-allow-origin'], 'http://localhost:5173');
    assert.equal(res.headers['access-control-allow-credentials'], 'true');
  });
});
