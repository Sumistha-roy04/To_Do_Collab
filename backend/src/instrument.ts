// Loaded before anything else so Sentry can hook into Express and HTTP.
// Monitoring is off unless SENTRY_DSN is set, so local runs and tests send nothing.
import * as Sentry from '@sentry/node';
import { config } from './config';

if (config.sentryDsn) {
  Sentry.init({
    dsn: config.sentryDsn,
    environment: process.env.SENTRY_ENVIRONMENT || (config.isProduction ? 'production' : 'development'),
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE) || 0.1,
  });
}
