/**
 * services/rankingService.js
 * Calculates and updates feed ranking scores on Status documents.
 */

import Status from '../models/Status.js';
import { calculateRankingScore, getEngagementRate } from '../utils/rankingAlgorithm.js';

export const updateStatusRankingScore = async (statusId) => {
  const status = await Status.findById(statusId);
  if (!status) return null;

  const rankingScore = calculateRankingScore({
    createdAt:   status.createdAt,
    engagement:  status.engagement,
    accountType: status.accountTypeAtCreation,
    trustScore:  status.trustScoreAtCreation,
  });

  const engagementRate = getEngagementRate(status.engagement, status.trustScoreAtCreation);

  status.rankingScore  = rankingScore;
  status.engagementRate = engagementRate;
  if (engagementRate > 0.05) status.trending = true;

  return status.save();
};

export const recalculateAllScores = async (batchSize = 1000) => {
  const total  = await Status.countDocuments({ isSpam: false, deletedAt: null });
  const batches = Math.ceil(total / batchSize);
  let processed = 0;

  for (let i = 0; i < batches; i++) {
    const statuses = await Status.find({ isSpam: false, deletedAt: null })
      .skip(i * batchSize).limit(batchSize)
      .select('_id createdAt engagement accountTypeAtCreation trustScoreAtCreation');

    for (const s of statuses) {
      await updateStatusRankingScore(s._id);
      processed++;
    }
    console.log(`[RankingService] ${processed}/${total}`);
  }
  return { processed, total };
};

export const getTopStatuses = async ({ skip = 0, limit = 20, timeframe = '24h' } = {}) => {
  const timeMs = timeframe === '24h' ? 86400000 : 604800000;
  const since  = new Date(Date.now() - timeMs);

  return Status.find({ createdAt: { $gte: since }, isSpam: false, deletedAt: null, visibility: 'public' })
    .sort({ rankingScore: -1, createdAt: -1 })
    .skip(skip).limit(limit)
    .populate('userId', 'username accountType avatar trustScore');
};

export const detectTrending = async (statusId, threshold = 50) => {
  const status = await Status.findById(statusId);
  if (!status) return false;

  const ageHours = (Date.now() - new Date(status.createdAt).getTime()) / 3600000;
  if (ageHours > 48) return false;

  const total = status.engagement.likes + status.engagement.comments * 2 + status.engagement.shares * 3;
  const velocity = total / (ageHours || 1);

  if (velocity >= threshold) {
    status.trending = true;
    return status.save();
  }
  return status;
};

export default { updateStatusRankingScore, recalculateAllScores, getTopStatuses, detectTrending };
