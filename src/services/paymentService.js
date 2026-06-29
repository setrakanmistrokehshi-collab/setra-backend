/**
 * services/paymentService.js
 * Stripe (USD/GBP/EUR) + Paystack (NGN) dual payment routing.
 * Stripe Connect for seller splits; Paystack subaccounts for NGN.
 */

import Stripe from 'stripe';
import axios from 'axios';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_placeholder');

export async function initializeStripeSession(ad, user) {
  const { amount, currency } = ad.price;

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [{
      price_data: {
        currency: currency.toLowerCase(),
        product_data: { name: ad.title },
        unit_amount: Math.round(amount * 100),
      },
      quantity: 1,
    }],
    payment_intent_data: {
      application_fee_amount: Math.round(amount * 0.1 * 100), // 10% platform fee
      transfer_data: { destination: ad.sellerId.stripeAccountId },
    },
    customer_email: user.email,
    metadata: {
      adId:     ad._id.toString(),
      buyerId:  user.clerkId,
      sellerId: ad.sellerId._id.toString(),
    },
    success_url: `${process.env.FRONTEND_URL}/success`,
    cancel_url:  `${process.env.FRONTEND_URL}/cancel`,
  });

  return session.url;
}

export async function initializePaystackTransaction(ad, user) {
  const { amount } = ad.price;

  const res = await axios.post(
    'https://api.paystack.co/transaction/initialize',
    {
      email:       user.email,
      amount:      amount * 100, // kobo
      subaccount:  ad.sellerId.paystackSubaccount,
      bearer:      'subaccount',
      callback_url:`${process.env.FRONTEND_URL}/success`,
      metadata:    { adId: ad._id.toString(), buyerId: user.clerkId },
    },
    { headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET}` } }
  );

  return res.data.data.authorization_url;
}

export function verifyStripeEvent(rawBody, sig) {
  return stripe.webhooks.constructEvent(
    rawBody,
    sig,
    process.env.STRIPE_WEBHOOK_SECRET
  );
}

export default { initializeStripeSession, initializePaystackTransaction, verifyStripeEvent };
