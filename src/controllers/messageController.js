/**
 * controllers/messageController.js
 */

import Message from '../models/Message.js';
import User from '../models/User.js';
import { encryptMessage, decryptMessage, generateMessageId } from '../utils/crypto.js';
import { enqueueMessage } from '../services/messageQueue.js';
import { ApiError } from '../utils/apiError.js';

// ── Send ──────────────────────────────────────────────────────────────────────

export async function send(req, res, next) {
  try {
    const { to, plaintext } = req.body;
    const from = req.clerkId;

    if (!to || typeof to !== 'string') throw ApiError.badRequest('Recipient required');
    if (!plaintext || typeof plaintext !== 'string') throw ApiError.badRequest('Message required');

    const text = plaintext.trim();
    if (!text) throw ApiError.badRequest('Message cannot be empty');
    if (text.length > 10_000) throw ApiError.badRequest('Message too long (max 10 000 chars)');

    const recipient = await User.findOne({ clerkId: to }).lean();
    if (!recipient) throw ApiError.notFound('Recipient not found');
    if (recipient.isBanned) throw ApiError.forbidden('Cannot message a banned user');

    const encrypted = encryptMessage(text, to);
    const messageId = generateMessageId();
    const timestamp = Date.now();

    await enqueueMessage({ messageId, from, to, ...encrypted, timestamp });

    res.status(202).json({ success: true, messageId, timestamp });
  } catch (err) {
    next(err);
  }
}

// ── Decrypt ───────────────────────────────────────────────────────────────────

export async function decrypt(req, res, next) {
  try {
    const { messageId } = req.body;
    const clerkId = req.clerkId;

    if (!messageId) throw ApiError.badRequest('messageId required');

    const msg = await Message.findOne({
      messageId,
      $or: [{ from: clerkId }, { to: clerkId }],
    });

    if (!msg) throw ApiError.notFound('Message not found');

    const plaintext = decryptMessage(msg.ciphertext, msg.iv, msg.tag, msg.salt, msg.to);

    // Mark read
    if (msg.to === clerkId && !msg.read) {
      await Message.updateOne({ messageId }, { read: true });
    }

    res.json({
      messageId,
      plaintext,
      from: msg.from,
      to: msg.to,
      timestamp: msg.timestamp,
      delivered: msg.delivered,
      read: msg.read,
    });
  } catch (err) {
    if (err.message?.includes('bad decrypt') || err.message?.includes('Unsupported state')) {
      return next(ApiError.badRequest('Cannot decrypt — wrong recipient or tampered message'));
    }
    next(err);
  }
}

// ── History ───────────────────────────────────────────────────────────────────

export async function history(req, res, next) {
  try {
    const { recipientId } = req.params;
    const clerkId = req.clerkId;
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    const before = req.query.before ? new Date(req.query.before) : null;

    if (before && isNaN(before.getTime())) {
      throw ApiError.badRequest('Invalid before timestamp');
    }

    const match = {
      $or: [
        { from: clerkId, to: recipientId },
        { from: recipientId, to: clerkId },
      ],
      deletedBySender: { $ne: true },      // crude — refine per-user later
      deletedByRecipient: { $ne: true },
    };
    if (before) match.timestamp = { $lt: before };

    const messages = await Message.find(match)
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();

    messages.reverse();

    res.json({ messages, hasMore: messages.length === limit });
  } catch (err) {
    next(err);
  }
}

// ── Conversations ─────────────────────────────────────────────────────────────

export async function conversations(req, res, next) {
  try {
    const clerkId = req.clerkId;

    const result = await Message.aggregate([
      { $match: { $or: [{ from: clerkId }, { to: clerkId }] } },
      { $sort: { timestamp: -1 } },
      {
        $group: {
          _id: {
            $cond: [{ $eq: ['$from', clerkId] }, '$to', '$from'],
          },
          lastMessage: { $first: '$$ROOT' },
          unreadCount: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$to', clerkId] }, { $eq: ['$read', false] }] },
                1,
                0,
              ],
            },
          },
        },
      },
      { $project: { partnerId: '$_id', lastMessage: 1, unreadCount: 1, _id: 0 } },
      { $sort: { 'lastMessage.timestamp': -1 } },
    ]);

    res.json({ conversations: result });
  } catch (err) {
    next(err);
  }
}

// ── Unread count ──────────────────────────────────────────────────────────────

export async function unreadCount(req, res, next) {
  try {
    const count = await Message.countDocuments({
      to: req.clerkId,
      read: false,
    });
    res.json({ unreadCount: count });
  } catch (err) {
    next(err);
  }
}

// ── Update status ─────────────────────────────────────────────────────────────

export async function updateStatus(req, res, next) {
  try {
    const { messageId } = req.params;
    const { status } = req.body;

    if (!['delivered', 'read'].includes(status)) {
      throw ApiError.badRequest('status must be "delivered" or "read"');
    }

    const msg = await Message.findOne({ messageId, to: req.clerkId });
    if (!msg) throw ApiError.notFound('Message not found');

    await Message.updateOne(
      { messageId },
      { [status === 'read' ? 'read' : 'delivered']: true }
    );

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// ── Delete ────────────────────────────────────────────────────────────────────

export async function remove(req, res, next) {
  try {
    const { messageId } = req.params;
    const clerkId = req.clerkId;

    const msg = await Message.findOne({
      messageId,
      $or: [{ from: clerkId }, { to: clerkId }],
    });
    if (!msg) throw ApiError.notFound('Message not found');

    const field = msg.from === clerkId ? 'deletedBySender' : 'deletedByRecipient';
    await Message.updateOne({ messageId }, { [field]: true });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
