/**
 * middleware/errorHandler.js
 * Single global error-handling middleware.
 * Must be mounted LAST in Express (4 params).
 */

import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  // Known structured error
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      error: err.message,
      code: err.code,
    });
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: messages.join(', '), code: 'VALIDATION' });
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return res.status(409).json({ error: `${field} already in use`, code: 'DUPLICATE' });
  }

  // Fallback
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: env.isDev ? err.message : 'Internal server error',
    code: 'INTERNAL',
  });
}
