import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  login,
  logout,
  refresh,
  forgotPassword,
  resetPassword,
  getMe,
  getLoginHistory,
  registerBusiness,
} from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  loginSchema,
  refreshSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  registerBusinessSchema,
} from '../validators/auth.validator.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts, please try again later.' },
});

router.post('/login', authLimiter, validate(loginSchema), login);
router.post('/refresh', validate(refreshSchema), refresh);
router.post('/logout', authenticate, logout);
router.post('/forgot-password', authLimiter, validate(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), resetPassword);
router.post('/register-business', authLimiter, validate(registerBusinessSchema), registerBusiness);

router.get('/me', authenticate, getMe);
router.get('/login-history', authenticate, getLoginHistory);

export default router;
