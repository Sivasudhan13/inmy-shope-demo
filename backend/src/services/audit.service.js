import { AuditLog } from '../models/AuditLog.js';
import { logger } from '../utils/logger.js';

export const recordAuditLog = async ({
  businessId = null,
  actorUserId = null,
  actorRole = null,
  action,
  resourceType,
  resourceId = null,
  req = null,
  metadata = {},
}) => {
  try {
    await AuditLog.create({
      businessId,
      actorUserId,
      actorRole,
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
      ipAddress: req?.ip || req?.connection?.remoteAddress || null,
      userAgent: req?.get?.('user-agent') || null,
      metadata,
    });
  } catch (err) {
    logger.warn('Failed to write audit log', { action, error: err.message });
  }
};
