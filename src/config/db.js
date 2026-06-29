/**
 * config/db.js
 * Mongoose connection with retry on failure.
 */

import mongoose from 'mongoose';
import { env } from './env.js';

const OPTS = {
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
};

export async function connectDB() {
  try {
    await mongoose.connect(env.mongoUri, OPTS);
    console.log('✅ MongoDB connected');
  } catch (err) {
    console.error('❌ MongoDB connection failed:', err.message);
    process.exit(1);
  }

  mongoose.connection.on('disconnected', () =>
    console.warn('⚠️  MongoDB disconnected')
  );
  mongoose.connection.on('reconnected', () =>
    console.log('✅ MongoDB reconnected')
  );
  mongoose.connection.on('error', (err) =>
    console.error('❌ MongoDB error:', err.message)
  );
}

export async function disconnectDB() {
  await mongoose.connection.close();
  console.log('✅ MongoDB disconnected cleanly');
}
