import { z } from 'zod';
import { ROLES } from '../config/permissions.js';

export const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required').optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email('Valid email is required'),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Valid reset token is required'),
  password: z.string().min(8, 'New password must be at least 8 characters'),
});

export const registerBusinessSchema = z.object({
  businessName: z.string().min(2).max(120),
  businessEmail: z.string().email(),
  phone: z.string().optional(),
  ownerName: z.string().min(2).max(100),
  ownerEmail: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const createStaffSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().optional(),
  password: z.string().min(8),
  role: z.enum([ROLES.BUSINESS_ADMIN, ROLES.STAFF]),
});
