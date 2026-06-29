/**
 * middleware/rateLimiter.js
 * Rate limiters using express-rate-limit.
 * For Redis-backed limiting at scale, swap to rate-limit-redis.
 */

import rateLimit from 'express-rate-limit';

const windowMs = 15 * 60 * 1000; // 15 minutes

/** Applied to all routes */
export const globalLimiter = rateLimit({
  windowMs,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.', code: 'RATE_LIMITED' },
});

/** Message send endpoint */
export const messageLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1 minute
  max: 30,
  message: { error: 'Message rate limit exceeded.', code: 'RATE_LIMITED' },
});

/** Auth endpoints */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many auth attempts.', code: 'RATE_LIMITED' },
});
