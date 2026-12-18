const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const config = require('./config');
const { requireAuth } = require('./auth');
const authRoutes = require('./routes/auth');
const workspaceRoutes = require('./routes/workspaces');
const taskRoutes = require('./routes/tasks');
const feed = require('./routes/feed');

// Used when the app runs without Socket.IO (for example in tests).
const noopRealtime = { toWorkspace() {}, toUser() {}, removeUserFromWorkspace() {} };

const corsOrigin = (origin, cb) => {
  if (!origin || config.clientOrigins.length === 0) return cb(null, true);
  return cb(null, config.clientOrigins.includes(origin));
};

function createApp({ realtime = noopRealtime } = {}) {
  const app = express();
  app.locals.realtime = realtime;
  app.set('trust proxy', 1); // Render/Vercel sit behind one proxy hop
  app.disable('x-powered-by');

  app.use(cors({ origin: corsOrigin, credentials: true }));
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    const db = mongoose.connection.readyState === 1 ? 'up' : 'down';
    res.status(db === 'up' ? 200 : 503).json({ status: db === 'up' ? 'ok' : 'degraded', db });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/workspaces', requireAuth, workspaceRoutes);
  app.use('/api/tasks', requireAuth, taskRoutes);
  app.use('/api/activity', requireAuth, feed.activity);
  app.use('/api/notifications', requireAuth, feed.notifications);

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large' });
    if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message });
    if (err.name === 'ValidationError') return res.status(400).json({ error: err.message });
    console.error('[API] Unexpected error:', err);
    return res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}

module.exports = { createApp };
