/**
 * controllers/userController.js
 */

import User from '../models/User.js';
import { ApiError } from '../utils/apiError.js';
import { invalidateUserCache } from '../middleware/auth.js';

// ── Profile ───────────────────────────────────────────────────────────────────

export async function getProfile(req, res, next) {
  try {
    const { userId } = req.params;
    const user = await User.findOne({ clerkId: userId })
      .select('-__v')
      .lean();
    if (!user) throw ApiError.notFound('User not found');
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res) {
  res.json({ user: req.user });
}

// ── Update profile ────────────────────────────────────────────────────────────

export async function updateProfile(req, res, next) {
  try {
    const { username, bio, country, avatar } = req.body;
    const allowed = {};
    if (username !== undefined) allowed.username = username;
    if (bio !== undefined) allowed.bio = bio;
    if (country !== undefined) allowed.country = country;
    if (avatar !== undefined) allowed.avatar = avatar;

    const user = await User.findOneAndUpdate(
      { clerkId: req.clerkId },
      allowed,
      { new: true, runValidators: true, lean: true }
    );

    await invalidateUserCache(req.clerkId);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

// ── Upload public key (for E2EE) ──────────────────────────────────────────────

export async function uploadPublicKey(req, res, next) {
  try {
    const { publicKey } = req.body;
    if (!publicKey || typeof publicKey !== 'string') {
      throw ApiError.badRequest('publicKey required');
    }

    await User.updateOne({ clerkId: req.clerkId }, { publicKey });
    await invalidateUserCache(req.clerkId);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function getPublicKey(req, res, next) {
  try {
    const user = await User.findOne({ clerkId: req.params.userId })
      .select('publicKey')
      .lean();
    if (!user) throw ApiError.notFound('User not found');
    res.json({ publicKey: user.publicKey || null });
  } catch (err) {
    next(err);
  }
}

// ── Search users ──────────────────────────────────────────────────────────────

export async function search(req, res, next) {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) throw ApiError.badRequest('Query must be at least 2 chars');

    const users = await User.find({
      $or: [
        { username: { $regex: q.trim(), $options: 'i' } },
        { email: { $regex: q.trim(), $options: 'i' } },
      ],
      isBanned: false,
    })
      .select('clerkId username avatar status')
      .limit(20)
      .lean();

    res.json({ users });
  } catch (err) {
    next(err);
  }
}
