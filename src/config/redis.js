/**
 * config/redis.js
 * Single shared ioredis client used across the app.
 * BullMQ requires ioredis; we use it for everything to avoid two client types.
 *
 * NOTE: For Socket.IO adapter, call .duplicate() on this client — never share
 * the same connection between subscriber and publisher roles.
 */

import Redis from 'ioredis';
import { env } from './env.js';

const OPTS = {
  maxRetriesPerRequest: null,   // required by BullMQ
  enableReadyCheck: false,
  lazyConnect: true,
  retryStrategy: (times) => {
    if (times > 10) return null;      // give up after 10 retries
    return Math.min(times * 200, 3000);
  },
};

// Singleton pub client
export const redis = new Redis(env.redisUrl, OPTS);

redis.on('connect', () => console.log('✅ Redis connected'));
redis.on('error', (err) => console.error('❌ Redis error:', err.message));
redis.on('reconnecting', () => console.log('🔄 Redis reconnecting…'));

// BullMQ needs its own connection (maxRetriesPerRequest: null is mandatory)
export function createWorkerConnection() {
  return new Redis(env.redisUrl, OPTS);
}
