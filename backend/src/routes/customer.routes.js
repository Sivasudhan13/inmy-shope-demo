import { Router } from 'express';
import {
  listCustomers,
  getCustomerDetails,
  createCustomer,
  recordCustomerInvoice,
  sendMarketingOffer,
} from '../controllers/customer.controller.js';
import {
  authenticate,
  enforceBusinessIsolation,
  requirePermission,
} from '../middleware/auth.middleware.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

router.use(authenticate, enforceBusinessIsolation);

router.get('/', requirePermission(PERMISSIONS.CUSTOMER_READ), listCustomers);
router.post('/', requirePermission(PERMISSIONS.CUSTOMER_WRITE), createCustomer);
router.post('/marketing/send-offer', requirePermission(PERMISSIONS.CONVERSATION_REPLY), sendMarketingOffer);
router.get('/:id', requirePermission(PERMISSIONS.CUSTOMER_READ), getCustomerDetails);
router.post('/:id/invoice', requirePermission(PERMISSIONS.CUSTOMER_WRITE), recordCustomerInvoice);

export default router;
