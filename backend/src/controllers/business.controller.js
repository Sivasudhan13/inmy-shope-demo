import { Business } from '../models/Business.js';
import { ROLES } from '../config/permissions.js';
import { ApiError, sendSuccess, asyncHandler } from '../utils/apiResponse.js';
import { recordAuditLog } from '../services/audit.service.js';

const slugify = (text) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

export const listBusinesses = asyncHandler(async (req, res) => {
  if (req.user.role !== ROLES.SUPER_ADMIN) {
    const business = await Business.findById(req.businessId);
    return sendSuccess(res, {
      message: 'Business retrieved',
      data: business ? [business] : [],
    });
  }

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) {
    filter.$or = [
      { name: { $regex: req.query.search, $options: 'i' } },
      { email: { $regex: req.query.search, $options: 'i' } },
    ];
  }

  const [businesses, total] = await Promise.all([
    Business.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Business.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Businesses retrieved',
    data: businesses,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

export const createBusiness = asyncHandler(async (req, res) => {
  const payload = { ...req.body };
  const baseSlug = payload.slug || slugify(payload.name);
  const existing = await Business.findOne({ slug: baseSlug });
  if (existing) {
    throw new ApiError(409, 'A business with this slug already exists');
  }
  payload.slug = baseSlug;

  const business = await Business.create(payload);

  await recordAuditLog({
    businessId: business._id,
    actorUserId: req.user._id,
    actorRole: req.user.role,
    action: 'business.create',
    resourceType: 'Business',
    resourceId: business._id,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Business created successfully',
    data: business,
  });
});

export const getCurrentBusiness = asyncHandler(async (req, res) => {
  const targetId = req.params.id || req.businessId;
  if (!targetId) {
    throw new ApiError(400, 'Business ID is required');
  }

  if (req.user.role !== ROLES.SUPER_ADMIN && String(targetId) !== String(req.businessId)) {
    throw new ApiError(403, 'Cross-business data access is forbidden');
  }

  const business = await Business.findById(targetId);
  if (!business) {
    throw new ApiError(404, 'Business not found');
  }

  return sendSuccess(res, {
    message: 'Business profile retrieved',
    data: business,
  });
});

export const updateBusiness = asyncHandler(async (req, res) => {
  const targetId = req.params.id || req.businessId;
  if (!targetId) {
    throw new ApiError(400, 'Business ID is required');
  }

  if (req.user.role !== ROLES.SUPER_ADMIN && String(targetId) !== String(req.businessId)) {
    throw new ApiError(403, 'Cross-business data access is forbidden');
  }

  // Only Super Admin can change business status
  if (req.body.status && req.user.role !== ROLES.SUPER_ADMIN) {
    delete req.body.status;
  }

  const business = await Business.findByIdAndUpdate(
    targetId,
    { $set: req.body },
    { new: true, runValidators: true }
  );

  if (!business) {
    throw new ApiError(404, 'Business not found');
  }

  await recordAuditLog({
    businessId: business._id,
    actorUserId: req.user._id,
    actorRole: req.user.role,
    action: 'business.update',
    resourceType: 'Business',
    resourceId: business._id,
    req,
  });

  return sendSuccess(res, {
    message: 'Business updated successfully',
    data: business,
  });
});
