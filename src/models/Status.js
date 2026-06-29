import mongoose from 'mongoose';

const statusSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    clerkId: { type: String, required: true, index: true },

    content: { type: String, required: true, maxlength: 5000, trim: true },
    media: [{
      url:      String,
      type:     { type: String, enum: ['image', 'video'] },
      publicId: String,
    }],

    engagement: {
      likes:    { type: Number, default: 0, index: true },
      comments: { type: Number, default: 0 },
      shares:   { type: Number, default: 0 },
      views:    { type: Number, default: 0, index: true },
    },
    engagementRate: { type: Number, default: 0, index: true },

    visibility: { type: String, enum: ['public', 'followers', 'private'], default: 'public' },

    accountTypeAtCreation: {
      type: String,
      enum: ['normal', 'professional', 'verified', 'business', 'ambassador'],
      default: 'normal',
    },
    trustScoreAtCreation: { type: Number, default: 1, min: 0, max: 5 },

    rankingScore: { type: Number, default: 0, index: true },
    trending:     { type: Boolean, default: false, index: true },

    hashtags: { type: [String], lowercase: true, index: true },
    mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],

    isEdited:  { type: Boolean, default: false },
    editedAt:  Date,
    deletedAt: Date,
    isSpam:    { type: Boolean, default: false, index: true },
    flagCount: { type: Number, default: 0 },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

statusSchema.index({ userId: 1, createdAt: -1 });
statusSchema.index({ rankingScore: -1, createdAt: -1 });
statusSchema.index({ visibility: 1, isSpam: 1, deletedAt: 1 });
statusSchema.index({ 'engagement.likes': -1, createdAt: -1 });
statusSchema.index({ hashtags: 1, createdAt: -1 });

export default mongoose.model('Status', statusSchema);
