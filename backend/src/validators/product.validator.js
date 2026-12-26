import { z } from 'zod';

const imageSchema = z.object({
  url: z.string().url('Valid image URL is required'),
  publicId: z.string().optional(),
  alt: z.string().optional(),
  isPrimary: z.boolean().optional(),
});

export const createProductSchema = z.object({
  name: z.string().min(1, 'Product name is required').max(200),
  sku: z.string().min(1, 'SKU is required').max(80),
  description: z.string().max(5000).optional(),
  categoryId: z.string().optional(),
  brand: z.string().max(100).optional(),
  mrp: z.coerce.number().min(0),
  sellingPrice: z.coerce.number().min(0),
  discountPercentage: z.coerce.number().min(0).max(100).optional(),
  taxPercentage: z.coerce.number().min(0).max(100).optional(),
  images: z.array(imageSchema).optional(),
  stockQuantity: z.coerce.number().int().min(0).default(0),
  isAvailable: z.boolean().optional(),
  sizes: z.array(z.string()).optional(),
  colours: z.array(z.string()).optional(),
  status: z.enum(['active', 'draft', 'archived']).optional(),
  productUrl: z.string().url().optional().or(z.literal('')),
  condition: z.enum(['new', 'refurbished', 'used']).optional(),
  syncToMeta: z.boolean().optional().default(true),
});

export const updateProductSchema = createProductSchema.partial();
