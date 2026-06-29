import PromoAd from '../models/PromoAd.js';

/**
 * Ad Service (Promotional Ads)
 * Handles ad creation, validation, and targeting
 */

/**
 * Create ad (only for verified/business users)
 */
export const createAd = async (userId, adData, user) => {
  try {
    // Only verified and business users can create ads
    if (!['verified', 'business', 'ambassador'].includes(user.accountType)) {
      throw new Error('Only verified or business users can create ads');
    }

    const ad = new PromoAd({
      userId,
      ...adData,
      approvedAt: user.accountType === 'ambassador' ? new Date() : null,
    });

    return ad.save();
  } catch (error) {
    console.error('[AdService] Error creating ad:', error);
    throw error;
  }
};

/**
 * Approve ad (admin only)
 */
export const approveAd = async (adId, adminId) => {
  try {
    const ad = await PromoAd.findByIdAndUpdate(
      adId,
      {
        status: 'active',
        approvedAt: new Date(),
        approvedBy: adminId,
      },
      { new: true }
    );

    return ad;
  } catch (error) {
    console.error('[AdService] Error approving ad:', error);
    throw error;
  }
};

/**
 * Reject ad
 */
export const rejectAd = async (adId, reason) => {
  try {
    const ad = await PromoAd.findByIdAndUpdate(
      adId,
      {
        status: 'rejected',
        rejectionReason: reason,
      },
      { new: true }
    );

    return ad;
  } catch (error) {
    console.error('[AdService] Error rejecting ad:', error);
    throw error;
  }
};

/**
 * Get active ads for feed injection
 */
export const getActiveAdsForFeed = async (limit = 3) => {
  try {
    const now = new Date();

    const ads = await PromoAd.find({
      status: 'active',
      startDate: { $lte: now },
      endDate: { $gte: now },
      spent: { $lt: '$budget' },
    })
      .sort({ 'performance.clicks': -1 })
      .limit(limit)
      .populate('userId', 'username accountType');

    return ads;
  } catch (error) {
    console.error('[AdService] Error fetching ads:', error);
    throw error;
  }
};

/**
 * Record ad impression
 */
export const recordImpression = async (adId) => {
  try {
    const ad = await PromoAd.findByIdAndUpdate(
      adId,
      {
        $inc: { 'performance.impressions': 1 },
      },
      { new: true }
    );

    // Calculate CTR
    if (ad.performance.impressions > 0) {
      ad.performance.ctr = ad.performance.clicks / ad.performance.impressions;
      await ad.save();
    }

    return ad;
  } catch (error) {
    console.error('[AdService] Error recording impression:', error);
    throw error;
  }
};

/**
 * Record ad click
 */
export const recordClick = async (adId, costPerClick = 0.5) => {
  try {
    const ad = await PromoAd.findById(adId);
    if (!ad) return null;

    ad.performance.clicks += 1;
    ad.spent += costPerClick;

    if (ad.performance.impressions > 0) {
      ad.performance.ctr = ad.performance.clicks / ad.performance.impressions;
    }

    // Auto-pause if budget exceeded
    if (ad.spent >= ad.budget) {
      ad.status = 'completed';
    }

    return ad.save();
  } catch (error) {
    console.error('[AdService] Error recording click:', error);
    throw error;
  }
};

/**
 * Get ads for review (pending approval)
 */
export const getPendingAdReviews = async (skip = 0, limit = 20) => {
  try {
    const ads = await PromoAd.find({ status: 'draft' })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('userId', 'username email accountType');

    return ads;
  } catch (error) {
    console.error('[AdService] Error fetching pending reviews:', error);
    throw error;
  }
};

export default {
  createAd,
  approveAd,
  rejectAd,
  getActiveAdsForFeed,
  recordImpression,
  recordClick,
  getPendingAdReviews,
};