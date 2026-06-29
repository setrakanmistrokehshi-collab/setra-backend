import mongoose from 'mongoose';

const promoAdSchema = new mongoose.Schema(
  {
    userId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title:   { type: String, required: true, maxlength: 100, trim: true },
    content: { type: String, required: true, maxlength: 500, trim: true },
    media:   { url: String, publicId: String },
    targetUrl: {
      type: String, required: true,
      validate: { validator: (v) => /^https?:\/\/.+/.test(v), message: 'Invalid URL' },
    },
    targeting: {
      ageMin:    { type: Number, min: 13, max: 120 },
      ageMax:    { type: Number, min: 13, max: 120 },
      genders:   [{ type: String, enum: ['male', 'female', 'all'] }],
      interests: [String],
      locations: [String],
    },
    budget:  { type: Number, required: true, min: 100 },
    spent:   { type: Number, default: 0 },
    status:  { type: String, enum: ['draft', 'active', 'paused', 'completed', 'rejected'], default: 'draft', index: true },
    performance: {
      impressions:  { type: Number, default: 0 },
      clicks:       { type: Number, default: 0 },
      conversions:  { type: Number, default: 0 },
      ctr:          { type: Number, default: 0 },
    },
    startDate:       { type: Date, required: true },
    endDate:         { type: Date, required: true },
    rejectionReason: String,
    approvedAt:      Date,
    approvedBy:      mongoose.Schema.Types.ObjectId,
  },
  { timestamps: true, toJSON: { getters: true } }
);

promoAdSchema.index({ userId: 1, status: 1, createdAt: -1 });
promoAdSchema.index({ status: 1, 'performance.impressions': -1 });
promoAdSchema.index({ startDate: 1, endDate: 1 });

export default mongoose.model('PromoAd', promoAdSchema);
