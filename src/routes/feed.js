import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import * as ctrl from '../controllers/feedController.js';

const router = Router();

router.get('/',              protect, asyncHandler(ctrl.getUserFeed));
router.get('/trending',               asyncHandler(ctrl.getTrendingFeed));
router.get('/search',                 asyncHandler(ctrl.searchFeed));
router.post('/like',         protect, asyncHandler(ctrl.likeStatus));
router.post('/unlike',       protect, asyncHandler(ctrl.unlikeStatus));
router.post('/comment',      protect, asyncHandler(ctrl.commentStatus));
router.post('/share',        protect, asyncHandler(ctrl.shareStatus));
router.get('/ranking/:statusId',      asyncHandler(ctrl.getStatusRankingScore));

export default router;
