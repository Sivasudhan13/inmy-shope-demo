import { Router } from 'express';
import {
  checkConnection,
  syncSingleProduct,
  updateCatalogProduct,
  deleteCatalogProduct,
  syncAllProducts,
  getProductSyncStatus,
  getBusinessSyncSummary,
} from '../controllers/metaCatalog.controller.js';
import {
  authenticate,
  enforceBusinessIsolation,
  requirePermission,
} from '../middleware/auth.middleware.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

router.use(authenticate, enforceBusinessIsolation);

router.get('/test-connection', requirePermission(PERMISSIONS.PRODUCT_READ), checkConnection);
router.get('/sync-status', requirePermission(PERMISSIONS.PRODUCT_READ), getBusinessSyncSummary);
router.get('/status/:productId', requirePermission(PERMISSIONS.PRODUCT_READ), getProductSyncStatus);

router.post('/sync/:productId', requirePermission(PERMISSIONS.PRODUCT_WRITE), syncSingleProduct);
router.put('/update/:productId', requirePermission(PERMISSIONS.PRODUCT_WRITE), updateCatalogProduct);
router.delete('/delete/:productId', requirePermission(PERMISSIONS.PRODUCT_WRITE), deleteCatalogProduct);
router.post('/sync-all', requirePermission(PERMISSIONS.PRODUCT_WRITE), syncAllProducts);

export default router;
