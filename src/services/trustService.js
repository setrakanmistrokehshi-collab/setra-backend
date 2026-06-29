import User from '../models/User.js';
import Status from '../models/Status.js';
import Engagement from '../models/Engagement.js';

/**
 * Trust Service
 * Calculates trust scores based on behavior patterns
 * Used for ranking and anti-abuse system
 */

const TRUST_FACTORS = {
  VERIFIED_BOOST: 1.5,
  PROFESSIONAL_BOOST: 1.2,
  ENGAGEMENT_SPIKE_PENALTY: -0.5,
  RAPID_FOLLOW_PENALTY: -0.3,
  CONSISTENT_ACTIVITY_BONUS: 0.3,
};

/**
 * Calculate initial trust score
 */
export const calculateTrustScore = async (userId) => {
  try {
    const user = await User.findById(userId);
    if (!user) return 1; // Default

    let score = 1;

    // Account type boost
    if (user.accountType === 'verified') {
      score += TRUST_FACTORS.VERIFIED_BOOST;
    } else if (user.accountType === 'professional') {
      score += TRUST_FACTORS.PROFESSIONAL_BOOST;
    }

    // Check for spam/abuse patterns
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000);

    // Rapid engagement pattern detection
    const recentEngagements = await Engagement.countDocuments({
      userId,
      createdAt: { $gte: sevenDaysAgo },
    });

    if (recentEngagements > 500) {
      // Abnormal spike
      score += TRUST_FACTORS.ENGAGEMENT_SPIKE_PENALTY;
    }

    // Account age bonus
    const accountAgeMonths =
      (Date.now() - new Date(user.createdAt).getTime()) / (30 * 86400000);
    if (accountAgeMonths > 3) {
      score += TRUST_FACTORS.CONSISTENT_ACTIVITY_BONUS;
    }

    // Clamp between 0-5
    return Math.min(Math.max(score, 0), 5);
  } catch (error) {
    console.error('[TrustService] Error calculating score:', error);
    return 1;
  }
};

/**
 * Detect suspicious behavior
 */
export const isSuspicious = async (userId) => {
  try {
    const user = await User.findById(userId);
    if (!user) return false;

    // Banned users are suspicious
    if (user.accountType === 'banned') return true;

    // Check for rapid engagement changes (>50% increase in 1 hour)
    // This would be detected via separate monitoring system
    // For now, check if flagged for spam
    return user.isSpam === true;
  } catch (error) {
    console.error('[TrustService] Error checking suspicious:', error);
    return false;
  }
};

/**
 * Apply trust penalty (for rule violations)
 */
export const applyTrustPenalty = async (userId, reason, penaltyAmount = 0.5) => {
  try {
    const user = await User.findById(userId);
    if (!user) return null;

    user.trustScore = Math.max(user.trustScore - penaltyAmount, 0);

    // Auto-ban if trust drops below threshold
    if (user.trustScore < 0.5 && user.accountType !== 'banned') {
      user.accountType = 'banned';
      console.log(`[TrustService] Auto-banned user ${userId}: ${reason}`);
    }

    return user.save();
  } catch (error) {
    console.error('[TrustService] Error applying penalty:', error);
    throw error;
  }
};

/**
 * Restore trust over time (gradual recovery)
 */
export const restoreTrustGradually = async (userId) => {
  try {
    const user = await User.findById(userId);
    if (!user || user.trustScore >= 5) return null;

    // Restore 0.1 per day of good behavior
    const daysSincePenalty = Math.floor(
      (Date.now() - new Date(user.updatedAt).getTime()) / 86400000
    );
    const recovery = Math.min(daysSincePenalty * 0.1, 1);

    user.trustScore = Math.min(user.trustScore + recovery, 5);
    return user.save();
  } catch (error) {
    console.error('[TrustService] Error restoring trust:', error);
    throw error;
  }
};

/**
 * Check if user can perform action based on trust
 */
export const canPerformAction = (user, action) => {
  const TRUST_REQUIREMENTS = {
    POST_STATUS: 0.5,
    ADD_COMMENT: 1,
    LIKE: 1,
    RUN_ADS: 3,
    MAKE_PAYMENT: 2,
  };

  return (user.trustScore || 1) >= (TRUST_REQUIREMENTS[action] || 0);
};

export default {
  calculateTrustScore,
  isSuspicious,
  applyTrustPenalty,
  restoreTrustGradually,
  canPerformAction,
};