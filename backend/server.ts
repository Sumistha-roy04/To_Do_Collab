import './src/instrument';
import http from 'node:http';
import mongoose from 'mongoose';
import { config } from './src/config';
import { logger } from './src/logger';
import { createApp } from './src/app';
import { attachRealtime } from './src/socket';

async function main() {
  if (config.isProduction && config.jwtSecretMissing) {
    logger.warn('JWT_SECRET is not set. Set it in your hosting dashboard; using an insecure fallback for now.');
  }
  if (config.isProduction && config.clientOrigins.length === 0) {
    logger.warn('CLIENT_ORIGINS is not set, so login sessions cannot be refreshed from the browser.');
  }

  await mongoose.connect(config.mongoUri);
  logger.info('MongoDB connected');

  const app = createApp();
  const server = http.createServer(app);
  const realtime = await attachRealtime(server);
  app.locals.realtime = realtime;

  server.listen(config.port, () => logger.info({ port: config.port }, 'TaskBoard API listening'));

  // Render and Docker send SIGTERM on deploys: finish in-flight requests, then exit.
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    server.close();
    await realtime.close();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start');
  process.exit(1);
});
