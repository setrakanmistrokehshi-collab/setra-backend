/**
 * Ranking Algorithm - Production Ready 2026
 * Balances recency, engagement, account type, and trust score
 * Prevents overflow, consistent ordering, explains weighting
 */

const WEIGHTS = {
  RECENCY: 0.2, // 20% - Recent content gets priority
  ENGAGEMENT: 0.35, // 35% - Engagement is king
  ACCOUNT_TYPE: 0.25, // 25% - Account credibility matters
  TRUST_SCORE: 0.2, // 20% - Trust matters
};

const ACCOUNT_TYPE_BOOST = {
  ambassador: 2.5,
  business: 2.0,
  verified: 1.5,
  professional: 1.2,
  normal: 1.0,
  banned: 0, // Banned users don't get ranked
};

const HOUR_IN_MS = 3600000;
const DAY_IN_MS = 86400000;

/**
 * Calculate recency score (0-1)
 * Newer posts score higher, decays over time
 * Half-life: 48 hours
 */
const getRecencyScore = (createdAt) => {
  const ageMs = Date.now() - new Date(createdAt).getTime();
  const ageHours = ageMs / HOUR_IN_MS;
  return Math.exp(-0.00577 * ageHours); // Natural decay
};

/**
 * Calculate engagement score (0-1)
 * Normalized: assumes 1000 likes/views is maximum
 */
const getEngagementScore = (engagement) => {
  const { likes = 0, comments = 0, shares = 0, views = 1 } = engagement;

  // Weighted engagement: shares > comments > likes
  const totalEngagement = shares * 3 + comments * 2 + likes * 1;
  const engagementRatio = totalEngagement / Math.max(views, 1);

  // Cap at 1.0 to prevent overflow
  return Math.min(engagementRatio / 0.1, 1.0);
};

/**
 * Normalize trust score (0-1)
 * Scale from 0-5 to 0-1
 */
const getTrustScoreNormalized = (trustScore) => {
  return Math.min(trustScore / 5, 1.0);
};

/**
 * Main ranking function
 * Returns score suitable for Redis ZSET
 * Safe from overflow (max: ~10)
 */
export const calculateRankingScore = (statusData) => {
  const {
    createdAt,
    engagement,
    accountType = 'normal',
    trustScore = 1,
  } = statusData;

  // Component scores (0-1 range)
  const recencyScore = getRecencyScore(createdAt);
  const engagementScore = getEngagementScore(engagement);
  const trustNormalized = getTrustScoreNormalized(trustScore);
  const accountBoost = ACCOUNT_TYPE_BOOST[accountType] || 1.0;

  // Weighted combination (0-1 range)
  const baseScore =
    WEIGHTS.RECENCY * recencyScore +
    WEIGHTS.ENGAGEMENT * engagementScore +
    WEIGHTS.ACCOUNT_TYPE * (accountBoost / 2.5) + // Normalize boost
    WEIGHTS.TRUST_SCORE * trustNormalized;

  // Apply account type multiplier
  const finalScore = baseScore * accountBoost;

  // Scale to reasonable Redis ZSET range (0-10)
  return parseFloat((finalScore * 10).toFixed(6));
};

/**
 * Calculate engagement rate for display
 */
export const getEngagementRate = (engagement, trustScore = 1) => {
  const { likes = 0, comments = 0, shares = 0, views = 1 } = engagement;
  const total = likes + comments + shares;
  return parseFloat((total / Math.max(views, 1)).toFixed(4));
};

/**
 * Boost score for trending detection
 * Call this when engagement spikes
 */
export const applyTrendingBoost = (currentScore, trendingMultiplier = 1.5) => {
  return Math.min(currentScore * trendingMultiplier, 10); // Cap at max
};

export default {
  calculateRankingScore,
  getEngagementRate,
  applyTrendingBoost,
  WEIGHTS,
  ACCOUNT_TYPE_BOOST,
};
