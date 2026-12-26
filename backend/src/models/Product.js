import mongoose from 'mongoose';

const variantSchema = new mongoose.Schema(
  {
    sku: { type: String, required: true, trim: true },
    size: { type: String, trim: true },
    colour: { type: String, trim: true },
    mrp: { type: Number, min: 0 },
    sellingPrice: { type: Number, min: 0 },
    stockQuantity: { type: Number, default: 0, min: 0 },
    imageUrl: { type: String, trim: true },
  },
  { _id: true }
);

const productSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 5000,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      index: true,
    },
    brand: {
      type: String,
      trim: true,
    },
    mrp: {
      type: Number,
      required: true,
      min: 0,
    },
    sellingPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    discountPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    taxPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    images: {
      type: [
        {
          url: { type: String, required: true },
          publicId: { type: String },
          alt: { type: String },
          isPrimary: { type: Boolean, default: false },
        },
      ],
      default: [],
    },
    stockQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    reservedQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    variants: {
      type: [variantSchema],
      default: [],
    },
    sizes: {
      type: [String],
      default: [],
    },
    colours: {
      type: [String],
      default: [],
    },
    weight: {
      value: { type: Number, min: 0 },
      unit: { type: String, enum: ['g', 'kg', 'ml', 'l'], default: 'g' },
    },
    dimensions: {
      length: { type: Number, min: 0 },
      width: { type: Number, min: 0 },
      height: { type: Number, min: 0 },
      unit: { type: String, enum: ['cm', 'mm', 'in'], default: 'cm' },
    },
    status: {
      type: String,
      enum: ['active', 'draft', 'archived'],
      default: 'active',
      index: true,
    },
    isNewArrival: {
      type: Boolean,
      default: false,
    },
    isBestSeller: {
      type: Boolean,
      default: false,
    },
    metaCatalogProductId: {
      type: String,
      trim: true,
      index: true,
    },
    metaSyncStatus: {
      type: String,
      enum: ['pending', 'synced', 'failed', 'not_synced'],
      default: 'not_synced',
    },
    metaLastSyncedAt: {
      type: Date,
    },
    metaSyncError: {
      type: String,
      trim: true,
    },
    productUrl: {
      type: String,
      trim: true,
    },
    condition: {
      type: String,
      enum: ['new', 'refurbished', 'used'],
      default: 'new',
    },
  },
  { timestamps: true }
);

productSchema.index({ businessId: 1, sku: 1 }, { unique: true });
productSchema.index({ businessId: 1, name: 'text', description: 'text', brand: 'text' });

export const Product = mongoose.model('Product', productSchema);
