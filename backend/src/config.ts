import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env'), quiet: true });

const env = process.env;
const isProduction = env.NODE_ENV === 'production';
const isTest = env.NODE_ENV === 'test';

const list = (v: string | undefined) => (v || '').split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);

type SameSite = 'lax' | 'strict' | 'none';
const sameSite = (env.COOKIE_SAMESITE || (isProduction ? 'none' : 'lax')).toLowerCase() as SameSite;

export const config = {
  isProduction,
  isTest,
  port: Number(env.PORT) || 5001,
  mongoUri: env.MONGO_URI || 'mongodb://127.0.0.1:27017/todo-collab',
  jwtSecret: env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtSecretMissing: !env.JWT_SECRET,
  /** Short lived token sent in the Authorization header. */
  accessTokenTtl: env.ACCESS_TOKEN_TTL || '15m',
  /** Long lived, rotating token kept in an httpOnly cookie. */
  refreshTokenDays: Number(env.REFRESH_TOKEN_DAYS) || 30,
  cookie: {
    name: 'tb_refresh',
    // Frontend (Vercel) and API (Render) are on different sites in production,
    // so the cookie must be SameSite=None + Secure there.
    sameSite,
    secure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : sameSite === 'none' || isProduction,
    path: '/api/auth',
  },
  /** Allowed browser origins, e.g. https://to-do-collab.vercel.app. Empty = any (dev only). */
  clientOrigins: list(env.CLIENT_ORIGINS),
  redisUrl: env.REDIS_URL || '',
  sentryDsn: env.SENTRY_DSN || '',
  logLevel: env.LOG_LEVEL || (isTest ? 'silent' : 'info'),
  authRateLimit: Number(env.AUTH_RATE_LIMIT) || 50,
};

export type Config = typeof config;
