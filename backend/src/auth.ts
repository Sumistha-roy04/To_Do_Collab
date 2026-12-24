import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { CookieOptions, RequestHandler, Response } from 'express';
import { config } from './config';
import { RefreshToken } from './models';
import { HttpError, type AuthedRequest } from './http';

// ── Access tokens: short lived JWTs sent as "Authorization: Bearer ..." ─────────────

export const signAccessToken = (userId: string) =>
  jwt.sign({ sub: userId, typ: 'access' }, config.jwtSecret, { expiresIn: config.accessTokenTtl } as jwt.SignOptions);

export const verifyAccessToken = (token: string): string => {
  const payload = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
  if (payload.typ !== 'access' || typeof payload.sub !== 'string') throw new Error('Wrong token type');
  return payload.sub;
};

export const requireAuth: RequestHandler = (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No token provided' });
    return;
  }
  try {
    (req as AuthedRequest).userId = verifyAccessToken(header.slice(7));
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
};

// ── Refresh tokens: random opaque values in an httpOnly cookie, stored hashed ───────
// Every refresh rotates the token. Re-using an old token means it was stolen, so the
// whole session family is revoked and the user has to log in again.

const hash = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: config.cookie.secure,
  sameSite: config.cookie.sameSite,
  path: config.cookie.path,
  maxAge: config.refreshTokenDays * 24 * 60 * 60 * 1000,
});

export const setRefreshCookie = (res: Response, token: string) =>
  res.cookie(config.cookie.name, token, cookieOptions());

export const clearRefreshCookie = (res: Response) => {
  const { maxAge: _ignored, ...rest } = cookieOptions();
  res.clearCookie(config.cookie.name, rest);
};

export async function issueRefreshToken(userId: string, family: string = crypto.randomUUID()) {
  const token = crypto.randomBytes(48).toString('base64url');
  await RefreshToken.create({
    tokenHash: hash(token),
    userId,
    family,
    expiresAt: new Date(Date.now() + config.refreshTokenDays * 86400000),
  });
  return token;
}

/** Validates and rotates a refresh token. Returns the user id and the new token. */
export async function rotateRefreshToken(token: string | undefined) {
  if (!token) throw new HttpError(401, 'Not signed in');
  const existing = await RefreshToken.findOne({ tokenHash: hash(token) });
  if (!existing || existing.expiresAt.getTime() < Date.now()) throw new HttpError(401, 'Session expired');

  if (existing.revokedAt) {
    // Reuse of a rotated token: treat the session as compromised.
    await RefreshToken.updateMany({ family: existing.family, revokedAt: null }, { revokedAt: new Date() });
    throw new HttpError(401, 'Session expired');
  }

  const next = await issueRefreshToken(existing.userId, existing.family);
  // Only rotate if nobody else rotated it at the same moment (two tabs refreshing together).
  const rotated = await RefreshToken.updateOne(
    { _id: existing._id, revokedAt: null },
    { revokedAt: new Date(), replacedBy: hash(next) },
  );
  if (rotated.modifiedCount === 0) {
    await RefreshToken.deleteOne({ tokenHash: hash(next) });
    throw new HttpError(401, 'Session expired');
  }
  return { userId: existing.userId, token: next };
}

export async function revokeRefreshToken(token: string | undefined) {
  if (!token) return;
  await RefreshToken.updateOne({ tokenHash: hash(token), revokedAt: null }, { revokedAt: new Date() });
}

export async function revokeAllSessions(userId: string) {
  await RefreshToken.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() });
}
