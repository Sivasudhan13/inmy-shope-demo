import mongoose from 'mongoose';

const addressSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, default: 'Home' },
    recipientName: { type: String, trim: true },
    phone: { type: String, trim: true },
    line1: { type: String, required: true, trim: true },
    line2: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pinCode: { type: String, required: true, trim: true },
    country: { type: String, default: 'India', trim: true },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const customerSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    name: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    whatsappNumber: {
      type: String,
      trim: true,
      index: true,
    },
    instagramUserId: {
      type: String,
      trim: true,
      index: true,
    },
    instagramUsername: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    addresses: {
      type: [addressSchema],
      default: [],
    },
    totalOrders: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalPurchaseAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastOrderDate: {
      type: Date,
    },
    lastInvoiceNumber: {
      type: String,
      trim: true,
    },
    lastInvoiceAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastInvoiceDate: {
      type: Date,
    },
    searchedKeywords: {
      type: [String],
      default: [],
    },
    interestedCategories: {
      type: [String],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    tags: {
      type: [String],
      default: [],
    },
    isBlocked: {
      type: Boolean,
      default: false,
      index: true,
    },
    accountLinkingVerified: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

customerSchema.index(
  { businessId: 1, whatsappNumber: 1 },
  { unique: true, partialFilterExpression: { whatsappNumber: { $type: 'string', $ne: '' } } }
);
customerSchema.index(
  { businessId: 1, instagramUserId: 1 },
  { unique: true, partialFilterExpression: { instagramUserId: { $type: 'string', $ne: '' } } }
);

export const Customer = mongoose.model('Customer', customerSchema);
