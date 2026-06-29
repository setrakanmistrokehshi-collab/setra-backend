/**
 * middleware/userRateLimiter.js
 * Per-user rate limiting (keyed on clerkId, falls back to IP).
 * Includes in-memory temp ban for repeat offenders.
 */

import rateLimit from 'express-rate-limit';

const banned = new Map(); // key → banUntil timestamp

export function banMiddleware(req, res, next) {
  const key     = req.clerkId || req.ip;
  const banUntil = banned.get(key);
  if (banUntil && Date.now() < banUntil) {
    return res.status(429).json({ error: 'Temporarily banned for abuse', code: 'TEMP_BANNED' });
  }
  next();
}

export function tempBan(key, minutes = 60) {
  banned.set(key, Date.now() + minutes * 60_000);
  setTimeout(() => banned.delete(key), minutes * 60_000 + 1000);
}

function createUserLimiter(max, windowMs) {
  return rateLimit({
    windowMs, max,
    keyGenerator: (req) => req.clerkId || req.ip,
    standardHeaders: true,
    legacyHeaders:   false,
    handler: (req, res) => {
      console.warn(`[RATE LIMIT] ${req.clerkId || req.ip} exceeded limit`);
      res.status(429).json({ error: 'Too many requests from this account', code: 'RATE_LIMITED' });
    },
  });
}

export const userMessageLimiter = createUserLimiter(30, 60_000);       // 30 msg/min
export const userAuthLimiter    = createUserLimiter(5,  15 * 60_000);  // 5 auth/15 min
