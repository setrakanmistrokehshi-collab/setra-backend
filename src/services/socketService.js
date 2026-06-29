/**
 * services/socketService.js
 * All Socket.IO event handlers.
 * Imported once in server.js after io is created.
 */

import { verifyToken } from '@clerk/backend';
import User from '../models/User.js';
import { env } from '../config/env.js';

// Global maps — survive module reloads in dev because server.js owns the io instance
const onlineUsers = new Map();   // clerkId → { clerkId, username, avatar, socketId }
const userSockets = new Map();   // clerkId → socketId
const messageRateMap = new Map(); // clerkId → { count, resetAt }

// ── Presence helpers ──────────────────────────────────────────────────────────

async function setPresence(clerkId, status) {
  try {
    await User.updateOne({ clerkId }, { status, lastSeen: new Date() });
  } catch (_) { /* non-fatal */ }
}

function broadcastOnline(io) {
  io.emit('online-users', Array.from(onlineUsers.values()));
}

// ── Rate limiter (per socket, resets every 60s) ───────────────────────────────

function checkMessageRate(clerkId, maxPerMinute = 30) {
  const now = Date.now();
  const record = messageRateMap.get(clerkId) || { count: 0, resetAt: now + 60_000 };

  if (now > record.resetAt) {
    record.count = 0;
    record.resetAt = now + 60_000;
  }

  record.count++;
  messageRateMap.set(clerkId, record);
  return record.count <= maxPerMinute;
}

// ── Auth middleware ───────────────────────────────────────────────────────────

async function authenticateSocket(socket, next) {
  try {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace('Bearer ', '');

    if (!token) return next(new Error('No token'));

    const session = await verifyToken(token, { secretKey: env.clerkSecretKey });
    socket.clerkId = session.sub;
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
}

// ── Main setup ────────────────────────────────────────────────────────────────

export function setupSocket(io) {
  // Export maps so workers can access them
  global.io = io;
  global.userSockets = userSockets;

  io.use(authenticateSocket);

  io.on('connection', async (socket) => {
    const { clerkId } = socket;

    // Load user info
    let username = 'Unknown';
    let avatar = '';
    try {
      const user = await User.findOne({ clerkId }).select('username avatar').lean();
      username = user?.username || 'Unknown';
      avatar = user?.avatar || '';
    } catch (_) { /* non-fatal */ }

    // Register
    userSockets.set(clerkId, socket.id);
    onlineUsers.set(clerkId, { clerkId, username, avatar, socketId: socket.id });
    await setPresence(clerkId, 'online');
    broadcastOnline(io);

    // Join personal room so server can target this user by clerkId
    socket.join(`user:${clerkId}`);

    // ── Events ──────────────────────────────────────────────────────────────

    // Typing indicators
    socket.on('typing-start', (recipientId) => {
      io.to(`user:${recipientId}`).emit('typing-start', { from: clerkId });
    });
    socket.on('typing-stop', (recipientId) => {
      io.to(`user:${recipientId}`).emit('typing-stop', { from: clerkId });
    });

    // Join a group room
    socket.on('join-group', (groupId) => {
      socket.join(`group:${groupId}`);
    });
    socket.on('leave-group', (groupId) => {
      socket.leave(`group:${groupId}`);
    });

    // Presence
    socket.on('update-presence', async (status, cb) => {
      const valid = ['online', 'away', 'busy'];
      if (!valid.includes(status)) return cb?.({ error: 'Invalid status' });
      await setPresence(clerkId, status);
      onlineUsers.set(clerkId, { ...onlineUsers.get(clerkId), status });
      broadcastOnline(io);
      cb?.({ success: true });
    });

    // Public key upload (E2EE)
    socket.on('upload-public-key', async (publicKey, cb) => {
      try {
        if (typeof publicKey !== 'string') return cb?.({ error: 'Invalid key' });
        await User.updateOne({ clerkId }, { publicKey });
        cb?.({ success: true });
      } catch { cb?.({ error: 'Failed' }); }
    });

    socket.on('get-public-key', async (targetClerkId, cb) => {
      try {
        const user = await User.findOne({ clerkId: targetClerkId }).select('publicKey').lean();
        cb?.(user?.publicKey || null);
      } catch { cb?.(null); }
    });

    // Heartbeat
    socket.on('heartbeat', (cb) => cb?.({ ts: Date.now() }));

    // Disconnect
    socket.on('disconnect', async () => {
      userSockets.delete(clerkId);
      onlineUsers.delete(clerkId);
      messageRateMap.delete(clerkId);
      await setPresence(clerkId, 'offline');
      broadcastOnline(io);
    });

    // Welcome
    socket.emit('connected', { clerkId, username, avatar, ts: Date.now() });
  });
}
