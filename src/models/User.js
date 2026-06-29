import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    clerkId: { type: String, required: true, unique: true, index: true },

    username: {
      type: String, unique: true, sparse: true, index: true,
      trim: true, lowercase: true,
      minlength: [3, 'Username must be at least 3 characters'],
      maxlength: [30, 'Username cannot exceed 30 characters'],
      match: [/^[a-z0-9._]+$/, 'Username can only contain lowercase letters, numbers, dots and underscores'],
    },

    email: {
      type: String, required: true, unique: true, index: true,
      trim: true, lowercase: true,
      match: [/^\w+([.-]?\w+)@\w+([.-]?\w+)(\.\w{2,3})+$/, 'Please enter a valid email address'],
    },

    avatar: {
      type: String,
      default: 'https://www.gravatar.com/avatar/00000000000000000000000000000000?d=mp&f=y',
    },

    bio:     { type: String, maxlength: 500, default: '' },
    country: { type: String, trim: true, maxlength: 100 },

    // ✅ FIX: Added 'admin' to enum — requireAdmin was permanently broken without this
    accountType: {
      type: String,
      enum: ['normal', 'professional', 'verified', 'business', 'ambassador', 'banned', 'admin'],
      default: 'normal', index: true,
    },

    // Social graph
    followersCount:  { type: Number, default: 0 },
    followingCount:  { type: Number, default: 0 },
    engagementScore: { type: Number, default: 0 },
    trustScore:      { type: Number, default: 1, min: 0, max: 5 },

    // Presence
    status:   { type: String, enum: ['online', 'offline', 'away', 'busy'], default: 'offline' },
    lastSeen: { type: Date, default: Date.now },

    // E2EE — client manages private key, server stores encrypted copy
    publicKey:           { type: String },
    encryptedPrivateKey: { type: String },
    keyIV:               { type: String },
    keyTag:              { type: String },

    // Abuse
    isBanned:    { type: Boolean, default: false, index: true },
    isSpam:      { type: Boolean, default: false },
    spamReports: { type: Number, default: 0 },

    // Payments
    stripeAccountId:    { type: String },
    paystackSubaccount: { type: String },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

userSchema.pre('save', function (next) {
  if (this.username) this.username = this.username.trim();
  if (this.email)    this.email    = this.email.trim().toLowerCase();
  if (this.country)  this.country  = this.country.trim();
  next();
});

userSchema.index({ accountType: 1, followersCount: -1 });

export default mongoose.model('User', userSchema);
