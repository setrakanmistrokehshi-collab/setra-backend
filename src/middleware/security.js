/**
 * middleware/security.js
 * Enhanced security middleware: CSP, custom injection detection, header guards.
 */

import helmet from 'helmet';

const isDev  = process.env.NODE_ENV === 'development';
const isProd = process.env.NODE_ENV === 'production';
const CLIENT_URL = process.env.CLIENT_URLS?.split(',')[0] || 'http://localhost:5173';
const API_URL    = process.env.API_URL || 'http://localhost:5000';

const wsConnectSrc = ["'self'", 'https://clerk.accounts.dev', 'https://api.clerk.com'];
if (isDev) {
  wsConnectSrc.push('ws://localhost:5000', 'wss://localhost:5000');
} else {
  wsConnectSrc.push(
    CLIENT_URL.replace(/^https?/, 'wss'),
    API_URL.replace(/^https?/, 'wss')
  );
}

export const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc:      ["'self'"],
      scriptSrc:       ["'self'", 'https://clerk.accounts.dev'],
      styleSrc:        ["'self'", 'https://fonts.googleapis.com'],
      imgSrc:          ["'self'", 'data:', 'https:'],
      connectSrc:      wsConnectSrc,
      objectSrc:       ["'none'"],
      baseUri:         ["'self'"],
      formAction:      ["'self'"],
      frameAncestors:  ["'none'"],
      mediaSrc:        ["'self'"],
      fontSrc:         ["'self'", 'https://fonts.gstatic.com'],
    },
  },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  crossOriginEmbedderPolicy: true,
  crossOriginOpenerPolicy:   true,
  referrerPolicy:            { policy: 'strict-origin-when-cross-origin' },
  frameguard:                { action: 'deny' },
  noSniff:                   true,
  hsts: { maxAge: isProd ? 31536000 : 0, includeSubDomains: true, preload: isProd },
});

const SUSPICIOUS = [
  '<script>', '</script>', 'javascript:',
  '\\${', '<%',
  '$ne', '$gt', '$lt', '$where',
];

export function customSecurityMiddleware(req, res, next) {
  if (req.path.startsWith('/socket.io')) return next();

  // Header size guard
  const maxHeader = isDev ? 16000 : 8000;
  if (JSON.stringify(req.headers).length > maxHeader) {
    return res.status(431).json({ error: 'Headers too large' });
  }

  // Require user-agent
  if (!req.headers['user-agent']) {
    return res.status(400).json({ error: 'Invalid client' });
  }

  // Injection detection
  const bodyStr = JSON.stringify(req.body || {}).toLowerCase();
  for (const pattern of SUSPICIOUS) {
    if (new RegExp(pattern, 'i').test(bodyStr)) {
      console.warn(`[SECURITY] Suspicious pattern "${pattern}" from ${req.ip}`);
      return res.status(400).json({ error: 'Invalid input detected' });
    }
  }

  // Additional headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  if (isProd) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');

  next();
}
