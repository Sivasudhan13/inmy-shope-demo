import { Router } from 'express';
import {
  listPayments,
  createCheckoutOrder,
  verifyPayment,
  createAndSendPaymentLink,
} from '../controllers/payment.controller.js';
import {
  authenticate,
  enforceBusinessIsolation,
  requirePermission,
} from '../middleware/auth.middleware.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

router.use(authenticate, enforceBusinessIsolation);

router.get('/', requirePermission(PERMISSIONS.PAYMENT_READ), listPayments);
router.post('/create-order', requirePermission(PERMISSIONS.ORDER_WRITE), createCheckoutOrder);
router.post('/verify', requirePermission(PERMISSIONS.ORDER_WRITE), verifyPayment);
router.post('/create-link', requirePermission(PERMISSIONS.ORDER_WRITE), createAndSendPaymentLink);

export default router;
