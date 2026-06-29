/**
 * server.js — entry point
 *
 * Boot order:
 *  1. Validate env
 *  2. Connect DB + Redis
 *  3. Build Express app with full security stack
 *  4. Mount all routes (payment webhooks before express.json)
 *  5. Attach Socket.IO with Redis adapter
 *  6. Listen
 */
import dns from 'node:dns';
dns.setServers(['8.8.8.8', '8.8.4.4']);

import 'dotenv/config';
import { validateEnv, env } from './config/env.js';
validateEnv();

import http    from 'http';
import express from 'express';
import cors    from 'cors';
import hpp     from 'hpp';
import morgan  from 'morgan';
import mongoSanitize from 'express-mongo-sanitize';
import { Server as SocketServer } from 'socket.io';
import { createAdapter }  from '@socket.io/redis-adapter';
import { clerkMiddleware } from '@clerk/express';

import { connectDB }   from './config/db.js';
import { redis }       from './config/redis.js';
import { setupSocket } from './services/socketService.js';

import { helmetMiddleware, customSecurityMiddleware } from './middleware/security.js';
import { errorHandler } from './middleware/errorHandler.js';
import { globalLimiter } from './middleware/rateLimiter.js';
import { banMiddleware } from './middleware/userRateLimiter.js';

// Routes
import clerkRoutes    from './routes/clerk.js';    // raw body, first
import paymentRoutes  from './routes/payments.js'; // raw body (webhooks), first
import messageRoutes  from './routes/messages.js';
import groupRoutes    from './routes/groups.js';
import userRoutes     from './routes/users.js';
import adminRoutes    from './routes/admin.js';
import feedRoutes     from './routes/feed.js';
import { setServers } from 'dns';

// ── Connections ───────────────────────────────────────────────────────────────
await connectDB();
await redis.connect().catch(() => {});

// ── Express ───────────────────────────────────────────────────────────────────
const app = express();
const httpServer = http.createServer(app);

app.set('trust proxy', 1);

// ── Security ──────────────────────────────────────────────────────────────────
app.use(helmetMiddleware);
app.use(hpp());
app.use(globalLimiter);
app.use(banMiddleware);

// ── CORS ──────────────────────────────────────────────────────────────────────
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || env.clientUrls.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: ${origin} not allowed`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// ── Raw-body routes FIRST (before express.json) ───────────────────────────────
app.use('/api/clerk',    clerkRoutes);
app.use('/api/payments', paymentRoutes);

// ── Body parsing + sanitization ───────────────────────────────────────────────
app.use(express.json({ limit: '20kb' }));
app.use(mongoSanitize());
app.use(customSecurityMiddleware);
app.use(env.isDev ? morgan('dev') : morgan('combined'));

// ── Clerk session ─────────────────────────────────────────────────────────────
app.use(clerkMiddleware());

// ── Health ────────────────────────────────────────────────────────────────────
app.get('/',       (_req, res) => res.json({ status: 'ok' }));
app.get('/health', (_req, res) =>
  res.json({ status: 'ok', uptime: Math.floor(process.uptime()), env: env.nodeEnv })
);

// ── API Routes ────────────────────────────────────────────────────────────────
app.use('/api/messages', messageRoutes);
app.use('/api/groups',   groupRoutes);
app.use('/api/users',    userRoutes);
app.use('/api/admin',    adminRoutes);
app.use('/api/feed',     feedRoutes);

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ error: 'Route not found', code: 'NOT_FOUND' }));

// ── Global error handler ──────────────────────────────────────────────────────
app.use(errorHandler);

// ── Socket.IO ─────────────────────────────────────────────────────────────────
const io = new SocketServer(httpServer, {
  cors: { origin: env.clientUrls, credentials: true },
  transports: ['websocket', 'polling'],
  pingTimeout:  20000,
  pingInterval: 25000,
});

const subClient = redis.duplicate();
await subClient.connect().catch(() => {});
redis.on('ready', () => {
  io.adapter(createAdapter(redis, subClient));
  console.log('✅ Socket.IO Redis adapter enabled');
});
setupSocket(io);

// ── Optional in-process worker ────────────────────────────────────────────────
if (env.workerEnabled) {
  import('./workers/messageWorker.js').catch((err) =>
    console.error('❌ Worker failed to start:', err.message)
  );
}

// ── Graceful shutdown ─────────────────────────────────────────────────────────
async function shutdown(signal) {
  console.log(`\n🛑 ${signal} — shutting down…`);
  httpServer.close(async () => {
    await redis.quit().catch(() => {});
    await subClient.quit().catch(() => {});
    console.log('✅ Clean shutdown');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));
process.on('uncaughtException',  (err)    => { console.error('❌', err); process.exit(1); });
process.on('unhandledRejection', (reason) => { console.error('❌', reason); process.exit(1); });

// ── Listen ────────────────────────────────────────────────────────────────────
httpServer.listen(env.port, () => {
  console.log(`\n🚀  Chat backend ready`);
  console.log(`    Port  : ${env.port}`);
  console.log(`    Env   : ${env.nodeEnv}`);
  console.log(`    Routes: messages, groups, users, admin, feed, payments`);
});
