const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { User } = require('../models');
const { asyncHandler, isNonEmptyString } = require('../http');
const { signToken, requireAuth } = require('../auth');
const { publicUser } = require('../services');

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AVATAR_RE = /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_AVATAR_CHARS = 3 * 1024 * 1024; // ~2 MB image once base64 encoded

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Older accounts may have been stored with mixed-case emails, so match case-insensitively.
const findByEmail = (email) => User.findOne({ email: new RegExp(`^${escapeRegex(email)}$`, 'i') });

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT) || 50,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts, please try again later' },
});

router.post('/register', authLimiter, asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!isNonEmptyString(name, 60) || typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'All fields are required' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_RE.test(normalizedEmail)) return res.status(400).json({ error: 'Please enter a valid email' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  if (await findByEmail(normalizedEmail)) return res.status(400).json({ error: 'Email already in use' });

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password: await bcrypt.hash(password, 10),
  });
  return res.status(201).json({ token: signToken(user.id), user: publicUser(user) });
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
  return res.json({ token: signToken(user.id), user: publicUser(user) });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findOne({ id: req.userId });
  if (!user) return res.status(404).json({ error: 'User not found' });
  return res.json(publicUser(user));
}));

router.put('/profile', requireAuth, asyncHandler(async (req, res) => {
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

module.exports = router;
