/**
 * controllers/adminController.js
 * Full admin control surface. All routes guarded by requireAdmin().
 *
 * Endpoints:
 *   GET  /admin/stats           — dashboard KPIs
 *   GET  /admin/analytics       — time-series data for charts
 *   GET  /admin/online          — live socket users
 *   GET  /admin/users           — paginated user list
 *   GET  /admin/users/:clerkId  — single user detail
 *   PATCH /admin/users/:clerkId/ban  — ban / unban
 *   PATCH /admin/users/:clerkId/type — change accountType
 *   DELETE /admin/messages/:messageId
 *   DELETE /admin/groups/:groupId
 *   GET  /admin/statuses        — paginated feed for moderation
 *   PATCH /admin/statuses/:statusId/remove — take down a post
 *   GET  /admin/transactions    — payment log
 *   GET  /admin/promo-ads       — promo ad review queue
 *   PATCH /admin/promo-ads/:adId/review — approve or reject
 *   GET  /admin/spam-reports    — flagged users
 */

import User        from '../models/User.js';
import Message     from '../models/Message.js';
import Group       from '../models/Group.js';
import Status      from '../models/Status.js';
import Transaction from '../models/Transaction.js';
import PromoAd     from '../models/PromoAd.js';
import { ApiError } from '../utils/apiError.js';
import { invalidateUserCache } from '../middleware/auth.js';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function paginate(req) {
  const page  = Math.max(parseInt(req.query.page)  || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  return { page, limit, skip: (page - 1) * limit };
}

// ─────────────────────────────────────────────────────────────────────────────
// Dashboard KPIs
// ─────────────────────────────────────────────────────────────────────────────

export async function stats(_req, res, next) {
  try {
    const [
      totalUsers,
      activeUsers,
      totalMessages,
      totalGroups,
      bannedUsers,
      totalStatuses,
      pendingAds,
      totalRevenue,
      spamUsers,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ status: 'online' }),
      Message.countDocuments(),
      Group.countDocuments(),
      User.countDocuments({ isBanned: true }),
      Status.countDocuments({ deletedAt: null }),
      PromoAd.countDocuments({ status: 'draft' }),
      Transaction.aggregate([
        { $match: { status: 'completed' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      User.countDocuments({ isSpam: true }),
    ]);

    const revenue = totalRevenue[0]?.total || 0;

    res.json({
      totalUsers,
      activeUsers,
      totalMessages,
      totalGroups,
      bannedUsers,
      totalStatuses,
      pendingAds,
      revenue,
      spamUsers,
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Time-series analytics (last 30 days)
// ─────────────────────────────────────────────────────────────────────────────

export async function analytics(_req, res, next) {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);

    const [userRegistrations, messageCounts, revenueSeries] = await Promise.all([
      // Daily user registrations
      User.aggregate([
        { $match: { createdAt: { $gte: thirtyDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // Daily message counts
      Message.aggregate([
        { $match: { timestamp: { $gte: thirtyDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // Daily completed revenue
      Transaction.aggregate([
        { $match: { status: 'completed', createdAt: { $gte: thirtyDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            total: { $sum: '$amount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    res.json({ userRegistrations, messageCounts, revenueSeries });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Live online users
// ─────────────────────────────────────────────────────────────────────────────

export async function onlineUsers(_req, res) {
  const users = global.userSockets
    ? Array.from(global.userSockets.entries()).map(([clerkId, socketId]) => ({
        clerkId,
        socketId,
      }))
    : [];

  res.json({ count: users.length, users });
}

// ─────────────────────────────────────────────────────────────────────────────
// User management
// ─────────────────────────────────────────────────────────────────────────────

export async function listUsers(req, res, next) {
  try {
    const { page, limit, skip } = paginate(req);

    const filter = {};
    if (req.query.banned === 'true')  filter.isBanned = true;
    if (req.query.banned === 'false') filter.isBanned = false;
    if (req.query.spam === 'true')    filter.isSpam = true;
    if (req.query.type)               filter.accountType = req.query.type;
    if (req.query.q) {
      const re = { $regex: req.query.q.trim(), $options: 'i' };
      filter.$or = [{ username: re }, { email: re }];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('clerkId username email avatar accountType isBanned isSpam spamReports status lastSeen createdAt trustScore')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    res.json({
      users,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
}

export async function getUser(req, res, next) {
  try {
    const user = await User.findOne({ clerkId: req.params.clerkId }).lean();
    if (!user) throw ApiError.notFound('User not found');

    // Also pull recent messages & group memberships
    const [recentMessages, groups] = await Promise.all([
      Message.find({ $or: [{ from: req.params.clerkId }, { to: req.params.clerkId }] })
        .sort({ timestamp: -1 }).limit(10).lean(),
      Group.find({ members: req.params.clerkId }).select('name members createdAt').lean(),
    ]);

    res.json({ user, recentMessages, groups });
  } catch (err) {
    next(err);
  }
}

export async function setBan(req, res, next) {
  try {
    const { clerkId } = req.params;
    const { ban, reason } = req.body;

    if (clerkId === req.clerkId) throw ApiError.badRequest('Cannot ban yourself');

    const user = await User.findOneAndUpdate(
      { clerkId },
      { isBanned: !!ban },
      { new: true, lean: true }
    );
    if (!user) throw ApiError.notFound('User not found');

    await invalidateUserCache(clerkId);

    if (ban && global.io && global.userSockets) {
      const socketId = global.userSockets.get(clerkId);
      if (socketId) {
        global.io.to(socketId).emit('force-disconnect', { reason: reason || 'Account banned' });
        global.io.sockets.sockets.get(socketId)?.disconnect(true);
      }
    }

    console.log(`🔨 Admin ${req.clerkId} ${ban ? 'banned' : 'unbanned'} ${clerkId} — reason: ${reason || 'none'}`);
    res.json({ success: true, isBanned: user.isBanned });
  } catch (err) {
    next(err);
  }
}

export async function setAccountType(req, res, next) {
  try {
    const { clerkId } = req.params;
    const { accountType } = req.body;

    const valid = ['normal', 'professional', 'verified', 'business', 'ambassador', 'admin'];
    if (!valid.includes(accountType)) {
      throw ApiError.badRequest(`accountType must be one of: ${valid.join(', ')}`);
    }

    const user = await User.findOneAndUpdate(
      { clerkId },
      { accountType },
      { new: true, lean: true }
    );
    if (!user) throw ApiError.notFound('User not found');

    await invalidateUserCache(clerkId);
    console.log(`🔧 Admin ${req.clerkId} set ${clerkId} accountType → ${accountType}`);
    res.json({ success: true, accountType: user.accountType });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Spam reports
// ─────────────────────────────────────────────────────────────────────────────

export async function spamReports(req, res, next) {
  try {
    const { page, limit, skip } = paginate(req);

    const [users, total] = await Promise.all([
      User.find({ isSpam: true })
        .select('clerkId username email spamReports trustScore createdAt isBanned')
        .sort({ spamReports: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments({ isSpam: true }),
    ]);

    res.json({ users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Message management
// ─────────────────────────────────────────────────────────────────────────────

export async function listMessages(req, res, next) {
  try {
    const { page, limit, skip } = paginate(req);

    const filter = {};
    if (req.query.from) filter.from = req.query.from;
    if (req.query.to)   filter.to   = req.query.to;

    const [messages, total] = await Promise.all([
      Message.find(filter)
        .select('messageId from to delivered read timestamp groupId')
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Message.countDocuments(filter),
    ]);

    res.json({ messages, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (err) {
    next(err);
  }
}

export async function deleteMessage(req, res, next) {
  try {
    const { messageId } = req.params;
    const result = await Message.deleteOne({ messageId });
    if (!result.deletedCount) throw ApiError.notFound('Message not found');

    console.log(`🗑️  Admin ${req.clerkId} deleted message ${messageId}`);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Group management
// ─────────────────────────────────────────────────────────────────────────────

export async function listGroups(req, res, next) {
  try {
    const { page, limit, skip } = paginate(req);

    const filter = {};
    if (req.query.q) {
      filter.name = { $regex: req.query.q.trim(), $options: 'i' };
    }

    const [groups, total] = await Promise.all([
      Group.find(filter)
        .select('name creator members admins isPrivate createdAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Group.countDocuments(filter),
    ]);

    // Enrich with member count
    const enriched = groups.map((g) => ({ ...g, memberCount: g.members.length }));
    res.json({ groups: enriched, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (err) {
    next(err);
  }
}

export async function deleteGroup(req, res, next) {
  try {
    const { groupId } = req.params;
    const group = await Group.findByIdAndDelete(groupId);
    if (!group) throw ApiError.notFound('Group not found');

    await Message.deleteMany({ groupId });

    console.log(`🗑️  Admin ${req.clerkId} deleted group ${groupId} ("${group.name}")`);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Content moderation (Feed / Statuses)
// ─────────────────────────────────────────────────────────────────────────────

export async function listStatuses(req, res, next) {
  try {
    const { page, limit, skip } = paginate(req);

    const filter = {};
    if (req.query.spam === 'true')  filter.isSpam = true;
    if (req.query.flagged === 'true') filter.flagCount = { $gt: 0 };
    if (req.query.clerkId) filter.clerkId = req.query.clerkId;

    const [statuses, total] = await Promise.all([
      Status.find(filter)
        .select('clerkId content hashtags engagement flagCount isSpam trending deletedAt createdAt')
        .sort({ flagCount: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Status.countDocuments(filter),
    ]);

    res.json({ statuses, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (err) {
    next(err);
  }
}

export async function removeStatus(req, res, next) {
  try {
    const { statusId } = req.params;
    const { reason } = req.body;

    const status = await Status.findByIdAndUpdate(
      statusId,
      { deletedAt: new Date(), isSpam: true },
      { new: true }
    );
    if (!status) throw ApiError.notFound('Status not found');

    console.log(`🗑️  Admin ${req.clerkId} removed status ${statusId} — reason: ${reason || 'none'}`);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Transactions
// ─────────────────────────────────────────────────────────────────────────────

export async function listTransactions(req, res, next) {
  try {
    const { page, limit, skip } = paginate(req);

    const filter = {};
    if (req.query.status)  filter.status  = req.query.status;
    if (req.query.gateway) filter.paymentMethod = req.query.gateway;
    if (req.query.from) {
      filter.createdAt = { $gte: new Date(req.query.from) };
    }

    const [transactions, total, totals] = await Promise.all([
      Transaction.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('adId', 'title')
        .lean(),
      Transaction.countDocuments(filter),
      Transaction.aggregate([
        { $match: { ...filter, status: 'completed' } },
        { $group: { _id: '$paymentMethod', total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
    ]);

    res.json({ transactions, pagination: { page, limit, total, pages: Math.ceil(total / limit) }, totals });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PromoAd review queue
// ─────────────────────────────────────────────────────────────────────────────

export async function listPromoAds(req, res, next) {
  try {
    const { page, limit, skip } = paginate(req);

    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    else filter.status = 'draft'; // default: pending review

    const [ads, total] = await Promise.all([
      PromoAd.find(filter)
        .populate('userId', 'username email avatar')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PromoAd.countDocuments(filter),
    ]);

    res.json({ ads, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (err) {
    next(err);
  }
}

export async function reviewPromoAd(req, res, next) {
  try {
    const { adId } = req.params;
    const { action, reason } = req.body; // action: 'approve' | 'reject'

    if (!['approve', 'reject'].includes(action)) {
      throw ApiError.badRequest('action must be "approve" or "reject"');
    }

    const update =
      action === 'approve'
        ? { status: 'active', approvedAt: new Date(), approvedBy: req.user._id }
        : { status: 'rejected', rejectionReason: reason || 'Policy violation' };

    const ad = await PromoAd.findByIdAndUpdate(adId, update, { new: true, lean: true });
    if (!ad) throw ApiError.notFound('PromoAd not found');

    console.log(`📋 Admin ${req.clerkId} ${action}d PromoAd ${adId}`);
    res.json({ success: true, ad });
  } catch (err) {
    next(err);
  }
}
