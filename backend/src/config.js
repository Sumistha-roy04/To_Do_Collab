const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.JWT_SECRET) {
  console.warn('[Config] JWT_SECRET is not set. Set it in your hosting dashboard; using an insecure fallback for now.');
}

// Comma separated list of allowed browser origins, e.g.
// CLIENT_ORIGINS=https://to-do-collab.vercel.app,http://localhost:5173
// Leave empty to allow any origin (handy for local development).
const clientOrigins = (process.env.CLIENT_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

module.exports = {
  isProduction,
  port: Number(process.env.PORT) || 5001,
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/todo-collab',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigins,
};
