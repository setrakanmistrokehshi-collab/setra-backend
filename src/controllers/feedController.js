import Status from '../models/Status.js';
import Engagement from '../models/Engagement.js';
import feedService from '../services/feedService.js';
import rankingService from '../services/rankingService.js';
import { getActiveAdsForFeed, recordImpression } from '../services/adService.js';
import { ApiError } from '../utils/apiError.js';

// GET /api/feed
export async function getUserFeed(req, res, next) {
  try {
    const skip  = parseInt(req.query.skip)  || 0;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);

    const statuses = await feedService.getUserFeed(req.user._id, { skip, limit });

    // Inject promo ads every 5 posts
    const feedWithAds = [...statuses];
    const ads = await getActiveAdsForFeed(2).catch(() => []);
    ads.forEach((ad, i) => {
      feedWithAds.splice((i + 1) * 5, 0, { type: 'ad', ...ad.toObject() });
      recordImpression(ad._id).catch(() => {});
    });

    res.json({ success: true, count: statuses.length, feed: feedWithAds });
  } catch (err) { next(err); }
}

// GET /api/feed/trending
export async function getTrendingFeed(req, res, next) {
  try {
    const skip  = parseInt(req.query.skip)  || 0;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const feed  = await feedService.getTrendingFeed({ skip, limit });
    res.json({ success: true, count: feed.length, feed });
  } catch (err) { next(err); }
}

// GET /api/feed/search?q=
export async function searchFeed(req, res, next) {
  try {
    const { q, skip = 0, limit = 20 } = req.query;
    if (!q || q.length < 2) throw ApiError.badRequest('Search query too short');
    const results = await feedService.searchStatuses(q, { skip: +skip, limit: +limit });
    res.json({ success: true, count: results.length, results });
  } catch (err) { next(err); }
}

// POST /api/feed/like
export async function likeStatus(req, res, next) {
  try {
    const { statusId } = req.body;
    const status = await Status.findById(statusId);
    if (!status) throw ApiError.notFound('Status not found');

    const result = await feedService.recordEngagement(req.user._id, statusId, 'like');
    if (!result.success) throw ApiError.conflict(result.reason, 'ALREADY_LIKED');

    res.json({ success: true, engagement: result.engagement });
  } catch (err) { next(err); }
}

// POST /api/feed/unlike
export async function unlikeStatus(req, res, next) {
  try {
    const { statusId } = req.body;
    const result = await feedService.undoEngagement(req.user._id, statusId, 'like');
    if (!result.success) throw ApiError.badRequest('Not liked');
    res.json({ success: true });
  } catch (err) { next(err); }
}

// POST /api/feed/comment
export async function commentStatus(req, res, next) {
  try {
    const { statusId, comment } = req.body;
    if (!comment || comment.length < 1 || comment.length > 1000) {
      throw ApiError.badRequest('Comment must be 1-1000 characters');
    }
    const result = await feedService.recordEngagement(req.user._id, statusId, 'comment', { comment });
    res.json({ success: true, engagement: result.engagement });
  } catch (err) { next(err); }
}

// POST /api/feed/share
export async function shareStatus(req, res, next) {
  try {
    const { statusId } = req.body;
    const result = await feedService.recordEngagement(req.user._id, statusId, 'share');
    if (!result.success) throw ApiError.conflict(result.reason);
    res.json({ success: true });
  } catch (err) { next(err); }
}

// GET /api/feed/ranking/:statusId  (debug)
export async function getStatusRankingScore(req, res, next) {
  try {
    const status = await Status.findById(req.params.statusId);
    if (!status) throw ApiError.notFound('Status not found');
    res.json({
      success: true,
      statusId: status._id,
      rankingScore:    status.rankingScore,
      engagementRate:  status.engagementRate,
      engagement:      status.engagement,
      accountType:     status.accountTypeAtCreation,
      trustScore:      status.trustScoreAtCreation,
      trending:        status.trending,
    });
  } catch (err) { next(err); }
}
