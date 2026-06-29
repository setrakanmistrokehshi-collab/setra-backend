/**
 * routes/clerk.js
 * Clerk webhook — syncs user.created / user.updated / user.deleted to MongoDB.
 *
 * Setup:
 *  1. Clerk Dashboard → Webhooks → add endpoint: POST /api/clerk/webhook
 *  2. Add CLERK_WEBHOOK_SECRET to .env
 *  3. Subscribe to: user.created, user.updated, user.deleted
 *
 * IMPORTANT: This route must be mounted BEFORE express.json() in server.js
 * because Svix needs the raw body for signature verification.
 */

import express from 'express';
import { Webhook } from 'svix';
import User from '../models/User.js';
import { invalidateUserCache } from '../middleware/auth.js';

const router = express.Router();

router.post(
  '/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    const secret = process.env.CLERK_WEBHOOK_SECRET;
    if (!secret) {
      console.error('❌ CLERK_WEBHOOK_SECRET not set');
      return res.status(500).json({ error: 'Webhook secret not configured' });
    }

    // Verify Svix signature
    const wh = new Webhook(secret);
    let event;
    try {
      event = wh.verify(req.body, {
        'svix-id':        req.headers['svix-id'],
        'svix-timestamp': req.headers['svix-timestamp'],
        'svix-signature': req.headers['svix-signature'],
      });
    } catch (err) {
      console.warn('❌ Clerk webhook bad signature:', err.message);
      return res.status(400).json({ error: 'Invalid signature' });
    }

    const { type, data } = event;

    try {
      if (type === 'user.created') {
        const email =
          data.email_addresses?.find((e) => e.id === data.primary_email_address_id)
            ?.email_address || '';

        await User.findOneAndUpdate(
          { clerkId: data.id },
          {
            $setOnInsert: {
              clerkId:  data.id,
              email,
              username: data.username || null,
              avatar:   data.image_url || undefined,
            },
          },
          { upsert: true, new: true }
        );
        console.log(`✅ user.created synced → ${data.id}`);

      } else if (type === 'user.updated') {
        const email =
          data.email_addresses?.find((e) => e.id === data.primary_email_address_id)
            ?.email_address || '';

        await User.findOneAndUpdate(
          { clerkId: data.id },
          {
            $set: {
              email,
              ...(data.username  && { username: data.username }),
              ...(data.image_url && { avatar: data.image_url }),
            },
          }
        );
        await invalidateUserCache(data.id);
        console.log(`✅ user.updated synced → ${data.id}`);

      } else if (type === 'user.deleted') {
        await User.findOneAndUpdate(
          { clerkId: data.id },
          { isBanned: true, status: 'offline' }
        );
        await invalidateUserCache(data.id);
        console.log(`✅ user.deleted soft-banned → ${data.id}`);
      }

      res.json({ received: true });
    } catch (err) {
      console.error('❌ Webhook handler error:', err.message);
      res.status(500).json({ error: 'Handler failed' });
    }
  }
);

export default router;
