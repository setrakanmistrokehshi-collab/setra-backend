/**
 * services/feedService.js
 * Feed logic: personalized feed, trending, search, engagement.
 * Redis-first for cache invalidation; MongoDB as source of truth.
 */

import Status from '../models/Status.js';
import Engagement from '../models/Engagement.js';
import User from '../models/User.js';
import { updateStatusRankingScore } from './rankingService.js';

export const recordEngagement = async (userId, statusId, engagementType, data = {}) => {
  if (engagementType === 'like') {
    const existing = await Engagement.findOne({ userId, statusId, type: 'like' });
    if (existing) return { success: false, reason: 'Already liked' };
  }

  const engagement = await Engagement.create({
    userId, statusId, type: engagementType, comment: data.comment,
  });

  const field = `engagement.${engagementType === 'like' ? 'likes' : engagementType === 'share' ? 'shares' : 'comments'}`;
  const status = await Status.findByIdAndUpdate(statusId, { $inc: { [field]: 1 } }, { new: true });

  if (status) await updateStatusRankingScore(statusId);

  return { success: true, engagement };
};

export const undoEngagement = async (userId, statusId, engagementType) => {
  const engagement = await Engagement.findOneAndDelete({ userId, statusId, type: engagementType });
  if (!engagement) return { success: false };

  const field = `engagement.${engagementType === 'like' ? 'likes' : engagementType === 'share' ? 'shares' : 'comments'}`;
  const status = await Status.findByIdAndUpdate(statusId, { $inc: { [field]: -1 } }, { new: true });
  if (status) await updateStatusRankingScore(statusId);

  return { success: true };
};

export const getUserFeed = async (userId, { skip = 0, limit = 20 } = {}) => {
  const user = await User.findById(userId).select('following').lean();
  if (!user) return [];

  return Status.find({
    $or: [{ userId: { $in: user.following || [] } }, { userId }],
    visibility: { $in: ['public', 'followers'] },
    isSpam: false, deletedAt: null,
  })
    .sort({ rankingScore: -1, createdAt: -1 })
    .skip(skip).limit(limit)
    .populate('userId', 'username accountType avatar trustScore followersCount')
    .lean();
};

export const getTrendingFeed = async ({ skip = 0, limit = 20 } = {}) => {
  return Status.find({ trending: true, visibility: 'public', isSpam: false, deletedAt: null })
    .sort({ rankingScore: -1, createdAt: -1 })
    .skip(skip).limit(limit)
    .populate('userId', 'username accountType avatar trustScore')
    .lean();
};

export const searchStatuses = async (query, { skip = 0, limit = 20 } = {}) => {
  const re = new RegExp(query, 'i');
  return Status.find({
    $or: [{ content: re }, { hashtags: re }],
    visibility: 'public', isSpam: false, deletedAt: null,
  })
    .sort({ rankingScore: -1 })
    .skip(skip).limit(limit)
    .populate('userId', 'username avatar')
    .lean();
};

export default { recordEngagement, undoEngagement, getUserFeed, getTrendingFeed, searchStatuses };
