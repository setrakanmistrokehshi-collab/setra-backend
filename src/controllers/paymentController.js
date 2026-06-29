/**
 * controllers/paymentController.js
 * Dual payment provider: Stripe (USD/GBP/EUR) + Paystack (NGN).
 * Routes currency to the correct provider automatically.
 */

import crypto from 'crypto';
import Ad from '../models/Ad.js';
import User from '../models/User.js';
import Transaction from '../models/Transaction.js';
import { initializeStripeSession, initializePaystackTransaction, verifyStripeEvent } from '../services/paymentService.js';
import { ApiError } from '../utils/apiError.js';

async function validateAd(adId, clerkId) {
  const ad = await Ad.findById(adId).populate('sellerId');
  if (!ad)              throw ApiError.notFound('Ad not found');
  if (ad.status !== 'active') throw ApiError.badRequest('Ad not available');
  if (ad.sellerId.clerkId === clerkId) throw ApiError.badRequest('Cannot buy your own ad');
  return ad;
}

// POST /api/payments/pay
export async function payForAd(req, res, next) {
  try {
    const { adId } = req.body;
    const ad   = await validateAd(adId, req.clerkId);
    const user = await User.findOne({ clerkId: req.clerkId });
    if (!user?.email) throw ApiError.badRequest('User email not found');

    const url = ad.price.currency === 'NGN'
      ? await initializePaystackTransaction(ad, user)
      : await initializeStripeSession(ad, user);

    res.json({ url });
  } catch (err) { next(err); }
}

// POST /api/payments/stripe-webhook  (raw body)
export async function stripeWebhook(req, res, next) {
  try {
    const event = verifyStripeEvent(req.body, req.headers['stripe-signature']);

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;

      const exists = await Transaction.findOne({ stripePaymentIntentId: session.payment_intent });
      if (exists) return res.sendStatus(200);

      const { adId, buyerId, sellerId } = session.metadata;
      await Ad.findByIdAndUpdate(adId, { status: 'sold' });
      await Transaction.create({
        adId, buyerId, sellerId,
        amount:   session.amount_total / 100,
        currency: session.currency.toUpperCase(),
        paymentMethod: 'stripe',
        stripeSessionId:        session.id,
        stripePaymentIntentId:  session.payment_intent,
        status:       'completed',
        completedAt:  new Date(),
        platformFee:  session.amount_total / 100 * 0.1,
        sellerPayout: session.amount_total / 100 * 0.9,
      });
    }

    res.json({ received: true });
  } catch (err) { next(err); }
}

// POST /api/payments/paystack-webhook  (raw body)
export async function paystackWebhook(req, res, next) {
  try {
    const hash = crypto
      .createHmac('sha512', process.env.PAYSTACK_SECRET || '')
      .update(JSON.stringify(req.body))
      .digest('hex');

    if (hash !== req.headers['x-paystack-signature']) {
      return res.sendStatus(401);
    }

    const event = req.body;

    if (event.event === 'charge.success') {
      const data = event.data;

      const exists = await Transaction.findOne({ paystackReference: data.reference });
      if (exists) return res.sendStatus(200);

      const { adId, buyerId } = data.metadata;
      const ad = await Ad.findByIdAndUpdate(adId, { status: 'sold' });

      await Transaction.create({
        adId, buyerId,
        sellerId:   ad.sellerId.toString(),
        amount:     data.amount / 100,
        currency:   data.currency.toUpperCase(),
        paymentMethod:       'paystack',
        paystackReference:   data.reference,
        status:              'completed',
        completedAt:         new Date(),
      });
    }

    res.sendStatus(200);
  } catch (err) { next(err); }
}
