import { Router } from 'express';
import {
  listProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} from '../controllers/product.controller.js';
import {
  authenticate,
  enforceBusinessIsolation,
  requirePermission,
} from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { createProductSchema, updateProductSchema } from '../validators/product.validator.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

router.use(authenticate, enforceBusinessIsolation);

router.get('/', requirePermission(PERMISSIONS.PRODUCT_READ), listProducts);
router.get('/:id', requirePermission(PERMISSIONS.PRODUCT_READ), getProductById);
router.post(
  '/',
  requirePermission(PERMISSIONS.PRODUCT_WRITE),
  validate(createProductSchema),
  createProduct
);
router.put(
  '/:id',
  requirePermission(PERMISSIONS.PRODUCT_WRITE),
  validate(updateProductSchema),
  updateProduct
);
router.delete('/:id', requirePermission(PERMISSIONS.PRODUCT_WRITE), deleteProduct);

export default router;
