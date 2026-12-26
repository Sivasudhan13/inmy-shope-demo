import { Router } from 'express';
import {
  listBusinesses,
  createBusiness,
  getCurrentBusiness,
  updateBusiness,
} from '../controllers/business.controller.js';
import {
  authenticate,
  authorizeRoles,
  enforceBusinessIsolation,
  requirePermission,
} from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { createBusinessSchema, updateBusinessSchema } from '../validators/business.validator.js';
import { ROLES, PERMISSIONS } from '../config/permissions.js';

const router = Router();

router.use(authenticate, enforceBusinessIsolation);

router.get('/', listBusinesses);
router.post(
  '/',
  authorizeRoles(ROLES.SUPER_ADMIN),
  validate(createBusinessSchema),
  createBusiness
);
router.get('/current', getCurrentBusiness);
router.get('/:id', requirePermission(PERMISSIONS.BUSINESS_READ), getCurrentBusiness);
router.put(
  '/:id',
  requirePermission(PERMISSIONS.BUSINESS_UPDATE),
  validate(updateBusinessSchema),
  updateBusiness
);

export default router;
