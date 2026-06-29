/**
 * middleware/auth.js
 * Thin, correct Clerk-based auth middleware.
 *
 * Depends on clerkMiddleware() being mounted before these handlers.
 * Sets req.clerkId and req.user for downstream routes.
 */

import { getAuth } from '@clerk/express';
import User from '../models/User.js';
import { redis } from '../config/redis.js';
import { ApiError } from '../utils/apiError.js';

const USER_CACHE_TTL = 60 * 60; // 1 hour

async function getCachedUser(clerkId) {
  try {
    const cached = await redis.get(`user:${clerkId}`);
    if (cached) return JSON.parse(cached);
  } catch (_) { /* ignore redis errors */ }

  const user = await User.findOne({ clerkId }).lean();
  if (user) {
    try {
      await redis.setex(`user:${clerkId}`, USER_CACHE_TTL, JSON.stringify(user));
    } catch (_) { /* ignore */ }
  }
  return user;
}

export async function invalidateUserCache(clerkId) {
  try {
    await redis.del(`user:${clerkId}`);
  } catch (_) { /* ignore */ }
}

/**
 * protect — require authenticated, non-banned user.
 * Sets req.clerkId and req.user.
 */
export async function protect(req, _res, next) {
  try {
    const auth = getAuth(req);
    if (!auth?.userId) throw ApiError.unauthorized();

    const user = await getCachedUser(auth.userId);
    if (!user) throw ApiError.unauthorized('User profile not found');
    if (user.isBanned) throw ApiError.forbidden('Account suspended');

    req.clerkId = auth.userId;
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * optionalAuth — authenticate if token present, continue if not.
 */
export async function optionalAuth(req, _res, next) {
  try {
    const auth = getAuth(req);
    if (auth?.userId) {
      const user = await getCachedUser(auth.userId);
      if (user && !user.isBanned) {
        req.clerkId = auth.userId;
        req.user = user;
      }
    }
    next();
  } catch {
    next(); // always continue for optional auth
  }
}

/**
 * requireAdmin — protect() + check accountType.
 */
export async function requireAdmin(req, res, next) {
  await protect(req, res, (err) => {
    if (err) return next(err);
    if (req.user.accountType !== 'admin') {
      return next(ApiError.forbidden('Admin access required'));
    }
    next();
  });
}

export default protect;
