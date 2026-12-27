import { Router } from 'express';
import {
  listOrders,
  getOrderById,
  createOrder,
  updateOrderStatus,
} from '../controllers/order.controller.js';
import {
  authenticate,
  enforceBusinessIsolation,
  requirePermission,
} from '../middleware/auth.middleware.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

router.use(authenticate, enforceBusinessIsolation);

router.get('/', requirePermission(PERMISSIONS.ORDER_READ), listOrders);
router.get('/:id', requirePermission(PERMISSIONS.ORDER_READ), getOrderById);
router.post('/', requirePermission(PERMISSIONS.ORDER_WRITE), createOrder);
router.put('/:id/status', requirePermission(PERMISSIONS.ORDER_WRITE), updateOrderStatus);

export default router;
