import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema({
  adId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Ad', required: true },
  buyerId:   { type: String, required: true },  // clerkId
  sellerId:  { type: String, required: true },  // clerkId
  amount:    { type: Number, required: true },
  currency:  { type: String, enum: ['USD', 'NGN', 'GBP', 'EUR'], default: 'USD' },
  status:    { type: String, enum: ['pending', 'completed', 'failed', 'refunded'], default: 'pending' },
  paymentMethod: { type: String, enum: ['stripe', 'paystack'], required: true },
  stripeSessionId:        String,
  stripePaymentIntentId:  String,
  paystackReference:      String,
  platformFee:   { type: Number, default: 0 },
  sellerPayout:  { type: Number, default: 0 },
  idempotencyKey:{ type: String, unique: true, sparse: true },
  metadata:      { type: Map, of: String },
  completedAt:   Date,
}, { timestamps: true });

transactionSchema.index({ buyerId: 1, createdAt: -1 });
transactionSchema.index({ sellerId: 1, createdAt: -1 });
transactionSchema.index({ adId: 1 });
transactionSchema.index({ stripePaymentIntentId: 1 });
transactionSchema.index({ paystackReference: 1 });

export default mongoose.model('Transaction', transactionSchema);
