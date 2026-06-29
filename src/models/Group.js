import mongoose from 'mongoose';

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, maxlength: 500 },
    avatar: { type: String },

    creator: { type: String, required: true, index: true }, // clerkId
    admins: [{ type: String }],   // clerkIds
    members: [{ type: String }],  // clerkIds

    isPrivate: { type: Boolean, default: false },
  },
  { timestamps: true }
);

groupSchema.index({ members: 1 });

export default mongoose.model('Group', groupSchema);
