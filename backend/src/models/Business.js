import mongoose from 'mongoose';

const businessSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    logoUrl: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    website: {
      type: String,
      trim: true,
    },
    address: {
      line1: { type: String, trim: true },
      line2: { type: String, trim: true },
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      postalCode: { type: String, trim: true },
      country: { type: String, trim: true, default: 'India' },
    },
    taxInfo: {
      gstin: { type: String, trim: true },
      pan: { type: String, trim: true },
      defaultTaxPercentage: { type: Number, default: 0, min: 0, max: 100 },
    },
    settings: {
      currency: { type: String, default: 'INR', uppercase: true },
      timezone: { type: String, default: 'Asia/Kolkata' },
      defaultDeliveryFee: { type: Number, default: 0, min: 0 },
      freeDeliveryThreshold: { type: Number, default: 0, min: 0 },
      lowStockThreshold: { type: Number, default: 5, min: 0 },
      orderPrefix: { type: String, default: 'ORD', uppercase: true, trim: true },
      autoReplyEnabled: { type: Boolean, default: true },
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'suspended'],
      default: 'active',
      index: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

export const Business = mongoose.model('Business', businessSchema);
