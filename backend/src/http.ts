import type { NextFunction, Request, RequestHandler, Response } from 'express';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Express 4 does not catch rejected promises, so every async route goes through this. */
export const asyncHandler = <R extends Request = Request>(
  fn: (req: R, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler => (req, res, next) => {
  fn(req as R, res, next).catch(next);
};

export const isNonEmptyString = (v: unknown, max = 200): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isDateString = (v: unknown): v is string =>
  typeof v === 'string' && DATE_RE.test(v) && !Number.isNaN(Date.parse(v));

/** Request after `requireAuth` has run. */
export interface AuthedRequest extends Request {
  userId: string;
}
