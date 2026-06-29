/**
 * middleware/ensureUser.js
 * Run after clerkMiddleware() + protect().
 * If a Clerk-authenticated user has no DB profile yet, create one.
 * Useful for first-login flows.
 */

import { clerkClient } from '@clerk/express';
import User from '../models/User.js';

export async function ensureUser(req, _res, next) {
  try {
    if (!req.clerkId) return next(); // optionalAuth path — nothing to do

    // User already fetched by protect()
    if (req.user) return next();

    // Create user from Clerk profile
    const clerkUser = await clerkClient.users.getUser(req.clerkId);

    const email =
      clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId)
        ?.emailAddress || '';

    const user = await User.findOneAndUpdate(
      { clerkId: req.clerkId },
      {
        $setOnInsert: {
          clerkId: req.clerkId,
          email,
          username: clerkUser.username || null,
          avatar: clerkUser.imageUrl || undefined,
        },
      },
      { upsert: true, new: true, lean: true }
    );

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}
