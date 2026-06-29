/**
 * middleware/validate.js
 * Thin Zod-based request validator.
 * Usage: router.post('/send', validate(sendSchema), ctrl.send)
 */

import { z } from 'zod';
import { ApiError } from '../utils/apiError.js';

/**
 * @param {z.ZodTypeAny} schema - Zod schema to validate req.body against
 */
export function validate(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const message = result.error.errors.map((e) => e.message).join(', ');
      return next(ApiError.badRequest(message, 'VALIDATION'));
    }
    req.body = result.data; // replace with parsed (coerced) data
    next();
  };
}

// ── Shared schemas ────────────────────────────────────────────────────────────

export const schemas = {
  sendMessage: z.object({
    to:        z.string().min(1, 'Recipient required'),
    plaintext: z.string().min(1, 'Message required').max(10_000, 'Message too long'),
  }),

  updatePresence: z.object({
    status: z.enum(['online', 'away', 'busy']),
  }),

  createGroup: z.object({
    name:        z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    memberIds:   z.array(z.string()).default([]),
  }),

  addMember: z.object({
    memberId: z.string().min(1),
  }),

  kickMember: z.object({
    memberId: z.string().min(1),
  }),

  manageAdmin: z.object({
    targetId: z.string().min(1),
    action:   z.enum(['promote', 'demote']),
  }),

  renameGroup: z.object({
    name: z.string().min(1).max(100),
  }),

  updateProfile: z.object({
    username: z.string().min(3).max(30).regex(/^[a-z0-9._]+$/).optional(),
    bio:      z.string().max(500).optional(),
    country:  z.string().max(100).optional(),
    avatar:   z.string().url().optional(),
  }),

  setBan: z.object({
    ban:    z.boolean(),
    reason: z.string().max(200).optional(),
  }),

  setAccountType: z.object({
    accountType: z.enum(['normal', 'professional', 'verified', 'business', 'ambassador']),
  }),
};
