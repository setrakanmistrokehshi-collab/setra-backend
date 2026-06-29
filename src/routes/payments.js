import express from 'express';
import { protect } from '../middleware/auth.js';
import * as ctrl from '../controllers/paymentController.js';

const router = express.Router();

// Webhooks need raw body — mounted before express.json() in server.js
router.post('/stripe-webhook',   express.raw({ type: 'application/json' }), ctrl.stripeWebhook);
router.post('/paystack-webhook', express.raw({ type: 'application/json' }), ctrl.paystackWebhook);

// Authenticated payment init
router.post('/pay', protect, ctrl.payForAd);

export default router;
