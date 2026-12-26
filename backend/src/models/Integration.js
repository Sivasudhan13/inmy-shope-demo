import mongoose from 'mongoose';

const integrationSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: ['whatsapp', 'instagram', 'razorpay', 'cloudinary'],
      required: true,
    },
    status: {
      type: String,
      enum: ['connected', 'disconnected', 'error', 'pending'],
      default: 'disconnected',
    },
    // WhatsApp Cloud API fields
    whatsapp: {
      phoneNumberId: { type: String, trim: true },
      wabaId: { type: String, trim: true },
      catalogId: { type: String, trim: true },
      webhookVerifyToken: { type: String, trim: true },
      encryptedAccessToken: { type: String, select: false },
      displayPhoneNumber: { type: String, trim: true },
    },
    // Instagram Messaging API fields (Phase 7)
    instagram: {
      instagramAccountId: { type: String, trim: true },
      pageId: { type: String, trim: true },
      username: { type: String, trim: true },
      encryptedAccessToken: { type: String, select: false },
      tokenExpiresAt: { type: Date },
    },
    // Razorpay fields (if per-business keys are configured)
    razorpay: {
      keyId: { type: String, trim: true },
      encryptedKeySecret: { type: String, select: false },
      encryptedWebhookSecret: { type: String, select: false },
      mode: { type: String, enum: ['test', 'live'], default: 'test' },
    },
    lastVerifiedAt: {
      type: Date,
    },
    lastError: {
      type: String,
    },
  },
  { timestamps: true }
);

integrationSchema.index({ businessId: 1, provider: 1 }, { unique: true });

export const Integration = mongoose.model('Integration', integrationSchema);
