import mongoose from 'mongoose';

const engagementSchema = new mongoose.Schema(
  {
    userId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    statusId: { type: mongoose.Schema.Types.ObjectId, ref: 'Status', required: true, index: true },
    type:     { type: String, enum: ['like', 'comment', 'share', 'view'], required: true },
    comment:  { type: String, maxlength: 1000, trim: true },
    isDeleted:{ type: Boolean, default: false },
  },
  { timestamps: true }
);

engagementSchema.index({ userId: 1, statusId: 1, type: 1 }, { unique: true, sparse: true });
engagementSchema.index({ statusId: 1, type: 1 });

export default mongoose.model('Engagement', engagementSchema);
