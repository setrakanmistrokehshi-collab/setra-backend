import mongoose from 'mongoose';

const groupKeySchema = new mongoose.Schema({
  group:         { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, unique: true },
  encryptionKey: { type: String, required: true },
  keyVersion:    { type: Number, default: 1 },
}, { timestamps: true });

export default mongoose.model('GroupKey', groupKeySchema);
