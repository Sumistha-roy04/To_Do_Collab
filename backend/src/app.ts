import crypto from 'node:crypto';
import express, { type ErrorRequestHandler } from 'express';
import cors, { type CorsOptionsDelegate } from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { pinoHttp } from 'pino-http';
import * as Sentry from '@sentry/node';
import { config } from './config';
import { logger } from './logger';
import { requireAuth } from './auth';
import { noopRealtime, type Realtime } from './realtime';
import authRoutes from './routes/auth';
import workspaceRoutes from './routes/workspaces';
import taskRoutes from './routes/tasks';
import { activityRouter, notificationsRouter } from './routes/feed';

/**
 * CORS rules:
 * - allowlisted origins (CLIENT_ORIGINS) may send cookies;
 * - in development with no allowlist every origin is allowed;
 * - in production with no allowlist, other origins may call the API but never with cookies,
 *   so no other website can use a visitor's refresh cookie.
 */
const corsDelegate: CorsOptionsDelegate = (req, cb) => {
  const origin = req.headers.origin;
  if (!origin) return cb(null, { origin: false });
  if (config.clientOrigins.includes(origin)) return cb(null, { origin: true, credentials: true });
  if (config.clientOrigins.length === 0 && !config.isProduction) return cb(null, { origin: true, credentials: true });
  if (config.clientOrigins.length === 0) return cb(null, { origin: true, credentials: false });
  return cb(null, { origin: false });
};

export function createApp({ realtime = noopRealtime }: { realtime?: Realtime } = {}) {
  const app = express();
  app.locals.realtime = realtime;
  app.set('trust proxy', 1); // Render and Vercel sit behind one proxy hop
  app.disable('x-powered-by');

  // One structured log line per request, tagged with a request id that is echoed back
  // in the X-Request-Id header so a user's bug report can be matched to the logs.
  app.use(pinoHttp({
    logger,
    genReqId: (req, res) => {
      const incoming = req.headers['x-request-id'];
      const id = typeof incoming === 'string' && incoming.length <= 100 ? incoming : crypto.randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    autoLogging: { ignore: (req) => req.url === '/api/health' },
    customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
    serializers: {
      req: (req) => ({ id: req.id, method: req.method, url: req.url }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
  }));

  app.use(cors(corsDelegate));
  app.use(cookieParser());
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    const up = mongoose.connection.readyState === 1;
    res.status(up ? 200 : 503).json({ status: up ? 'ok' : 'degraded', db: up ? 'up' : 'down' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/workspaces', requireAuth, workspaceRoutes);
  app.use('/api/tasks', requireAuth, taskRoutes);
  app.use('/api/activity', requireAuth, activityRouter);
  app.use('/api/notifications', requireAuth, notificationsRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Unexpected (5xx) errors are reported to Sentry when SENTRY_DSN is set.
  if (config.sentryDsn) Sentry.setupExpressErrorHandler(app);

  const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
    if (err.type === 'entity.parse.failed') return void res.status(400).json({ error: 'Invalid JSON body' });
    if (err.type === 'entity.too.large') return void res.status(413).json({ error: 'Request body too large' });
    if (err.status && err.status < 500) return void res.status(err.status).json({ error: err.message });
    if (err.name === 'ValidationError') return void res.status(400).json({ error: err.message });
    req.log.error({ err }, 'Unexpected error');
    res.status(500).json({ error: 'Something went wrong', requestId: req.id });
  };
  app.use(errorHandler);

  return app;
}
