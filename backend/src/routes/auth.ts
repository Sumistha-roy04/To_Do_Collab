import { Router, type Request, type RequestHandler } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import type { AuthResponse } from '../../../shared/types';
import { config } from '../config';
import { User } from '../models';
import { asyncHandler, isNonEmptyString, type AuthedRequest } from '../http';
import {
  clearRefreshCookie, issueRefreshToken, requireAuth, revokeAllSessions, revokeRefreshToken,
  rotateRefreshToken, setRefreshCookie, signAccessToken,
} from '../auth';
import { publicUser } from '../services';

const router = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AVATAR_RE = /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_AVATAR_CHARS = 3 * 1024 * 1024; // ~2 MB image once base64 encoded

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Older accounts may have been stored with mixed-case emails, so match case-insensitively.
const findByEmail = (email: string) => User.findOne({ email: new RegExp(`^${escapeRegex(email)}$`, 'i') });

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.authRateLimit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts, please try again later' },
});

// The refresh cookie is sent automatically by the browser, so cookie-only endpoints also
// require a custom header. Browsers can't add it cross-site without passing the CORS check.
export const CSRF_HEADER = 'x-taskboard-csrf';
const requireCsrfHeader: RequestHandler = (req, res, next) => {
  if (req.get(CSRF_HEADER) !== '1') {
    res.status(403).json({ error: 'Missing CSRF header' });
    return;
  }
  next();
};

const refreshCookie = (req: Request): string | undefined => req.cookies?.[config.cookie.name];

async function startSession(res: Parameters<typeof setRefreshCookie>[0], userId: string) {
  setRefreshCookie(res, await issueRefreshToken(userId));
  return signAccessToken(userId);
}

router.post('/register', authLimiter, asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!isNonEmptyString(name, 60) || typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'All fields are required' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_RE.test(normalizedEmail)) return res.status(400).json({ error: 'Please enter a valid email' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  if (await findByEmail(normalizedEmail)) return res.status(400).json({ error: 'Email already in use' });

  const user = await User.create({ name: name.trim(), email: normalizedEmail, password: await bcrypt.hash(password, 10) });
  const body: AuthResponse = { accessToken: await startSession(res, user.id), user: publicUser(user) };
  return res.status(201).json(body);
}));

router.post('/login', authLimiter, asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Invalid credentials' });
  }
  const user = await findByEmail(email.trim());
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(400).json({ error: 'Invalid credentials' });
  }
  const body: AuthResponse = { accessToken: await startSession(res, user.id), user: publicUser(user) };
  return res.json(body);
}));

router.post('/refresh', requireCsrfHeader, asyncHandler(async (req, res) => {
  try {
    const { userId, token } = await rotateRefreshToken(refreshCookie(req));
    const user = await User.findOne({ id: userId });
    if (!user) {
      clearRefreshCookie(res);
      return res.status(401).json({ error: 'Session expired' });
    }
    setRefreshCookie(res, token);
    const body: AuthResponse = { accessToken: signAccessToken(userId), user: publicUser(user) };
    return res.json(body);
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
}));

router.post('/logout', requireCsrfHeader, asyncHandler(async (req, res) => {
  await revokeRefreshToken(refreshCookie(req));
  clearRefreshCookie(res);
  return res.json({ success: true });
}));

router.post('/logout-all', requireAuth, asyncHandler<AuthedRequest>(async (req, res) => {
  await revokeAllSessions(req.userId);
  clearRefreshCookie(res);
  return res.json({ success: true });
}));

router.get('/me', requireAuth, asyncHandler<AuthedRequest>(async (req, res) => {
  const user = await User.findOne({ id: req.userId });
  if (!user) return res.status(404).json({ error: 'User not found' });
  return res.json(publicUser(user));
}));

router.put('/profile', requireAuth, asyncHandler<AuthedRequest>(async (req, res) => {
  const user = await User.findOne({ id: req.userId });
  if (!user) return res.status(404).json({ error: 'User not found' });

  const { name, bio, avatar } = req.body || {};
  if (name !== undefined) {
    if (!isNonEmptyString(name, 60)) return res.status(400).json({ error: 'Name must be 1-60 characters' });
    user.name = name.trim();
  }
  if (bio !== undefined) {
    if (typeof bio !== 'string' || bio.length > 300) return res.status(400).json({ error: 'Bio must be under 300 characters' });
    user.bio = bio;
  }
  if (avatar !== undefined) {
    if (avatar === null || avatar === '') {
      user.avatar = null;
    } else if (typeof avatar !== 'string' || !AVATAR_RE.test(avatar) || avatar.length > MAX_AVATAR_CHARS) {
      return res.status(400).json({ error: 'Avatar must be a PNG, JPG, GIF or WebP image under 2 MB' });
    } else {
      user.avatar = avatar;
    }
  }
  user.updatedAt = new Date().toISOString();
  await user.save();
  return res.json(publicUser(user));
}));

export default router;
