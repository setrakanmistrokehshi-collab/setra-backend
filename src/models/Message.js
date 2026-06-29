import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema({
  messageId:  { type: String, required: true, unique: true, index: true },
  from:       { type: String, required: true, index: true },
  to:         { type: String, required: true, index: true },

  // HKDF-AES-256-GCM encrypted payload
  ciphertext: { type: String, required: true },
  iv:         { type: String, required: true },
  tag:        { type: String, required: true },
  salt:       { type: String, required: true },
  version:    { type: String, default: '1' }, // encryption key version

  delivered: { type: Boolean, default: false },
  read:      { type: Boolean, default: false },

  deletedBySender:    { type: Boolean, default: false },
  deletedByRecipient: { type: Boolean, default: false },

  groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', default: null },

  timestamp: { type: Date, default: Date.now },
});

messageSchema.index({ from: 1, to: 1, timestamp: -1 });
messageSchema.index({ to: 1, read: 1, delivered: 1 });
messageSchema.index({ groupId: 1, timestamp: -1 });
messageSchema.index({ timestamp: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

export default mongoose.model('Message', messageSchema);
