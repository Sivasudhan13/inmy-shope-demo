import { verifyAccessToken } from '../utils/jwt.js';
import { ApiError } from '../utils/apiResponse.js';
import { User } from '../models/User.js';
import { ROLES, hasPermission } from '../config/permissions.js';

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Authentication required');
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);

    const user = await User.findById(decoded.sub).select('-passwordHash');
    if (!user) {
      throw new ApiError(401, 'User account not found');
    }
    if (user.status !== 'active') {
      throw new ApiError(403, 'User account is inactive or suspended');
    }

    req.user = user;
    req.businessId = user.businessId ? user.businessId.toString() : null;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(new ApiError(401, 'Access token expired'));
    }
    if (error.name === 'JsonWebTokenError') {
      return next(new ApiError(401, 'Invalid access token'));
    }
    return next(error);
  }
};

export const authorizeRoles = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(new ApiError(403, 'Insufficient role permissions'));
  }
  return next();
};

export const requirePermission = (permission) => (req, res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (!hasPermission(req.user.role, permission)) {
    return next(new ApiError(403, `Missing required permission: ${permission}`));
  }
  return next();
};

/**
 * Enforces strict multi-tenant business isolation.
 * Super Admins may optionally scope via `x-business-id` header or query param.
 * Business-scoped users are strictly locked to `req.user.businessId`.
 */
export const enforceBusinessIsolation = (req, res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }

  if (req.user.role === ROLES.SUPER_ADMIN) {
    const requestedBusinessId = req.headers['x-business-id'] || req.query.businessId || req.params.businessId;
    req.businessId = requestedBusinessId ? String(requestedBusinessId) : null;
    return next();
  }

  if (!req.user.businessId) {
    return next(new ApiError(403, 'User is not associated with any business'));
  }

  // Reject any attempt to access another business via params, query, or body
  const targetBusinessId = req.params.businessId || req.body?.businessId || req.query?.businessId;
  if (targetBusinessId && String(targetBusinessId) !== String(req.user.businessId)) {
    return next(new ApiError(403, 'Cross-business data access is forbidden'));
  }

  req.businessId = String(req.user.businessId);
  return next();
};
