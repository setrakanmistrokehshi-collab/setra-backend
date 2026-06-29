import mongoose from 'mongoose';

const adSchema = new mongoose.Schema({
  groupId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
  sellerId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title:      { type: String, required: true },
  description:{ type: String, required: true },
  image:      String,
  price: {
    amount:   { type: Number, required: true },
    currency: { type: String, uppercase: true, minlength: 3, maxlength: 3, default: 'USD' },
  },
  targetCountries: [String],
  minAge:      Number,
  budget:      Number,
  impressions: { type: Number, default: 0 },
  expiresAt:   { type: Date, required: true },
  status:      { type: String, enum: ['active', 'expired', 'sold'], default: 'active' },
}, { timestamps: true });

export default mongoose.model('Ad', adSchema);
