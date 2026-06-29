import User from '../models/User.js';
import Status from '../models/Status.js';
import Engagement from '../models/Engagement.js';

/**
 * Anti-Abuse Service
 * Detects fake engagement, spam, and unusual patterns
 */

const ABUSE_THRESHOLDS = {
  ENGAGEMENTS_PER_HOUR: 100,
  SAME_CONTENT_THRESHOLD: 0.8, // 80% similarity
  RAPID_FOLLOW_THRESHOLD: 50, // follows per hour
  RAPID_LIKE_THRESHOLD: 200, // likes per hour
};

/**
 * Detect spam account patterns
 */
export const detectSpamAccount = async (userId) => {
  try {
    const user = await User.findById(userId);
    if (!user) return false;

    // Check engagement velocity
    const oneHourAgo = new Date(Date.now() - 3600000);
    const recentEngagements = await Engagement.countDocuments({
      userId,
      createdAt: { $gte: oneHourAgo },
    });

    if (recentEngagements > ABUSE_THRESHOLDS.ENGAGEMENTS_PER_HOUR) {
      return { spam: true, reason: 'Abnormal engagement velocity' };
    }

    // Check for engagement on own posts (fake engagement)
    const ownPosts = await Status.find({ userId });
    const ownPostIds = ownPosts.map((p) => p._id);

    const selfEngagements = await Engagement.countDocuments({
      userId,
      statusId: { $in: ownPostIds },
    });

    if (selfEngagements > ownPosts.length * 5) {
      return { spam: true, reason: 'Excessive self-engagement' };
    }

    return { spam: false };
  } catch (error) {
    console.error('[AbuseService] Error detecting spam:', error);
    return { spam: false, error };
  }
};

/**
 * Flag suspicious engagement
 */
export const flagSuspiciousEngagement = async (userId, statusId, reason) => {
  try {
    const engagement = await Engagement.findOne({ userId, statusId });
    if (!engagement) return null;

    // Remove engagement
    await Engagement.deleteOne({ _id: engagement._id });

    // Update status engagement count
    const status = await Status.findByIdAndUpdate(
      statusId,
      { $inc: { 'engagement.likes': -1 } },
      { new: true }
    );

    // Penalize user
    const user = await User.findById(userId);
    if (user) {
      user.isSpam = true;
      user.spamReports = (user.spamReports || 0) + 1;
      await user.save();
    }

    console.log(`[AbuseService] Flagged suspicious engagement: ${reason}`);
    return { removed: true, reason };
  } catch (error) {
    console.error('[AbuseService] Error flagging engagement:', error);
    throw error;
  }
};

/**
 * Detect fake engagement patterns
 * - Same user liking many posts in short time
 * - Coordinated engagement from multiple new accounts
 */
export const detectFakeEngagement = async (statusId) => {
  try {
    const status = await Status.findById(statusId);
    if (!status) return { fake: false };

    // Get last 50 likes
    const recentLikes = await Engagement.find({
      statusId,
      type: 'like',
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('userId', 'createdAt accountType trustScore');

    // Check if many are from new accounts (< 7 days old)
    const newAccountLikes = recentLikes.filter((like) => {
      const accountAgeDays =
        (Date.now() - new Date(like.userId.createdAt).getTime()) / 86400000;
      return accountAgeDays < 7;
    });

    if (newAccountLikes.length > recentLikes.length * 0.6) {
      return { fake: true, reason: 'Engagement from new accounts', count: newAccountLikes.length };
    }

    // Check if low-trust accounts are engaging
    const lowTrustLikes = recentLikes.filter((like) => like.userId.trustScore < 1);

    if (lowTrustLikes.length > recentLikes.length * 0.7) {
      return { fake: true, reason: 'Engagement from low-trust accounts', count: lowTrustLikes.length };
    }

    return { fake: false };
  } catch (error) {
    console.error('[AbuseService] Error detecting fake engagement:', error);
    throw error;
  }
};

/**
 * Clean engagement (remove suspicious records)
 * Run periodically as background job
 */
export const cleanSuspiciousEngagement = async () => {
  try {
    const oneWeekAgo = new Date(Date.now() - 7 * 86400000);

    // Find engagements from banned users
    const bannedEngagements = await Engagement.find({
      userId: { $in: await User.find({ accountType: 'banned' }).select('_id') },
    });

    let removed = 0;

    for (const engagement of bannedEngagements) {
      await Engagement.deleteOne({ _id: engagement._id });
      removed++;
    }

    console.log(`[AbuseService] Cleaned ${removed} engagements from banned users`);
    return { removed };
  } catch (error) {
    console.error('[AbuseService] Error cleaning engagement:', error);
    throw error;
  }
};

export default {
  detectSpamAccount,
  flagSuspiciousEngagement,
  detectFakeEngagement,
  cleanSuspiciousEngagement,
  ABUSE_THRESHOLDS,
};
