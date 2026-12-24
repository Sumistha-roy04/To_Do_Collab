import pino from 'pino';
import { config } from './config';

// JSON logs in production (easy to search in Render / any log service), pretty logs locally.
export const logger = pino({
  level: config.logLevel,
  base: { service: 'taskboard-api' },
  redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
  transport: !config.isProduction && !config.isTest && process.stdout.isTTY
    ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } }
    : undefined,
});
