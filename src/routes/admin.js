import { Router } from 'express';
import { requireAdmin } from '../middleware/auth.js';
import { validate, schemas } from '../middleware/validate.js';
import * as ctrl from '../controllers/adminController.js';

const router = Router();
router.use(requireAdmin);

// ── KPIs & analytics ──────────────────────────────────────────────────────────
router.get('/stats',      ctrl.stats);
router.get('/analytics',  ctrl.analytics);
router.get('/online',     ctrl.onlineUsers);

// ── Users ─────────────────────────────────────────────────────────────────────
router.get('/users',                                                      ctrl.listUsers);
router.get('/users/:clerkId',                                             ctrl.getUser);
router.patch('/users/:clerkId/ban',  validate(schemas.setBan),            ctrl.setBan);
router.patch('/users/:clerkId/type', validate(schemas.setAccountType),    ctrl.setAccountType);

// ── Spam reports ─────────────────────────────────────────────────────────────
router.get('/spam-reports',   ctrl.spamReports);

// ── Messages ──────────────────────────────────────────────────────────────────
router.get('/messages',                   ctrl.listMessages);
router.delete('/messages/:messageId',     ctrl.deleteMessage);

// ── Groups ────────────────────────────────────────────────────────────────────
router.get('/groups',                ctrl.listGroups);
router.delete('/groups/:groupId',    ctrl.deleteGroup);

// ── Feed / Content moderation ─────────────────────────────────────────────────
router.get('/statuses',                       ctrl.listStatuses);
router.patch('/statuses/:statusId/remove',    ctrl.removeStatus);

// ── Transactions ──────────────────────────────────────────────────────────────
router.get('/transactions',   ctrl.listTransactions);

// ── PromoAd review ────────────────────────────────────────────────────────────
router.get('/promo-ads',                    ctrl.listPromoAds);
router.patch('/promo-ads/:adId/review',     ctrl.reviewPromoAd);

export default router;
