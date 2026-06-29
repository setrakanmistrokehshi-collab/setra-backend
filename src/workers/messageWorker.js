/**
 * workers/messageWorker.js
 * Standalone BullMQ worker — run as a separate process in production:
 *   node src/workers/messageWorker.js
 *
 * In single-dyno dev mode, the server can import this via WORKER_ENABLED=true.
 */

import 'dotenv/config';
import { Worker } from 'bullmq';
import mongoose from 'mongoose';
import { createWorkerConnection } from '../config/redis.js';
import { connectDB } from '../config/db.js';
import { validateEnv } from '../config/env.js';
import Message from '../models/Message.js';
import { QUEUE_NAME } from '../services/messageQueue.js';

validateEnv();
await connectDB();

const connection = createWorkerConnection();

const worker = new Worker(
  QUEUE_NAME,
  async (job) => {
    const { messageId, from, to, ciphertext, iv, tag, salt, timestamp, groupId } = job.data;

    // 1. Persist message
    await Message.create({
      messageId, from, to,
      ciphertext, iv, tag, salt,
      timestamp: new Date(timestamp),
      groupId: groupId || null,
    });

    // 2. Real-time delivery via Socket.IO global (only if running in-process)
    if (global.io) {
      const payload = { messageId, from, ciphertext, iv, tag, salt, timestamp, groupId };

      if (groupId) {
        // Deliver to group room
        global.io.to(`group:${groupId}`).emit('receive-message', payload);
      } else {
        // Deliver to specific user socket
        const socketId = global.userSockets?.get(to);
        if (socketId) {
          global.io.to(socketId).emit('receive-message', payload);
        }
      }

      // Mark delivered if socket found
      await Message.updateOne({ messageId }, { delivered: true });
    }

    return { ok: true };
  },
  { connection, concurrency: 10 }
);

worker.on('completed', (job) => {
  console.log(`✅ Message job ${job.id} completed`);
});

worker.on('failed', (job, err) => {
  console.error(`❌ Message job ${job?.id} failed:`, err.message);
});

process.on('SIGTERM', async () => {
  await worker.close();
  await mongoose.connection.close();
  process.exit(0);
});

console.log('🔄 Message worker started');
