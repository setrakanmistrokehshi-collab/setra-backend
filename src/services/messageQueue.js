/**
 * services/messageQueue.js
 * BullMQ queue for reliable message delivery.
 * The worker (src/workers/messageWorker.js) processes jobs.
 */

import { Queue } from 'bullmq';
import { createWorkerConnection } from '../config/redis.js';

export const QUEUE_NAME = 'chat:messages';

// One queue instance for the whole process
let _queue = null;

export function getMessageQueue() {
  if (!_queue) {
    _queue = new Queue(QUEUE_NAME, {
      connection: createWorkerConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: { age: 3600, count: 1000 },
        removeOnFail: { age: 86400 },
      },
    });
  }
  return _queue;
}

/**
 * Enqueue a message job.
 * @param {object} payload - { messageId, from, to, ciphertext, iv, tag, salt, timestamp, groupId? }
 */
export async function enqueueMessage(payload) {
  const queue = getMessageQueue();
  await queue.add('deliver', payload);
}
