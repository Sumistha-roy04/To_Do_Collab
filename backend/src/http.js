// Small helpers shared by the route modules.

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Express 4 does not catch rejected promises, so every async route goes through this.
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const isNonEmptyString = (v, max = 200) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDateString = (v) => typeof v === 'string' && DATE_RE.test(v) && !Number.isNaN(Date.parse(v));

module.exports = { HttpError, asyncHandler, isNonEmptyString, isDateString };
