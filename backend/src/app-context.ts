import type { Request } from 'express';
import type { Realtime } from './realtime';

/** The realtime layer is stored on the Express app so routes and tests share one instance. */
export const realtimeOf = (req: Request): Realtime => req.app.locals.realtime as Realtime;
