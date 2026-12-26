import { z } from 'zod';

export const createBusinessSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens')
    .optional(),
  description: z.string().max(1000).optional(),
  email: z.string().email(),
  phone: z.string().optional(),
  website: z.string().url().optional().or(z.literal('')),
  address: z
    .object({
      line1: z.string().optional(),
      line2: z.string().optional(),
      city: z.string().optional(),
      state: z.string().optional(),
      postalCode: z.string().optional(),
      country: z.string().optional(),
    })
    .optional(),
});

export const updateBusinessSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  description: z.string().max(1000).optional(),
  logoUrl: z.string().url().optional().or(z.literal('')),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  website: z.string().url().optional().or(z.literal('')),
  address: z
    .object({
      line1: z.string().optional(),
      line2: z.string().optional(),
      city: z.string().optional(),
      state: z.string().optional(),
      postalCode: z.string().optional(),
      country: z.string().optional(),
    })
    .optional(),
  taxInfo: z
    .object({
      gstin: z.string().optional(),
      pan: z.string().optional(),
      defaultTaxPercentage: z.number().min(0).max(100).optional(),
    })
    .optional(),
  settings: z
    .object({
      currency: z.string().min(3).max(3).optional(),
      timezone: z.string().optional(),
      defaultDeliveryFee: z.number().min(0).optional(),
      freeDeliveryThreshold: z.number().min(0).optional(),
      lowStockThreshold: z.number().min(0).optional(),
      orderPrefix: z.string().min(1).max(10).optional(),
      autoReplyEnabled: z.boolean().optional(),
    })
    .optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
});
