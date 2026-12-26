import { Product } from '../models/Product.js';
import { ApiError, sendSuccess, asyncHandler } from '../utils/apiResponse.js';
import { recordAuditLog } from '../services/audit.service.js';
import { syncProductToMeta, deleteProductFromMeta } from '../services/metaCatalog.service.js';

export const listProducts = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.businessId) filter.businessId = req.businessId;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.metaSyncStatus) filter.metaSyncStatus = req.query.metaSyncStatus;
  if (req.query.categoryId) filter.categoryId = req.query.categoryId;
  if (req.query.search) {
    filter.$or = [
      { name: { $regex: req.query.search, $options: 'i' } },
      { sku: { $regex: req.query.search, $options: 'i' } },
      { brand: { $regex: req.query.search, $options: 'i' } },
    ];
  }

  const [products, total] = await Promise.all([
    Product.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Products retrieved',
    data: products,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

export const getProductById = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.businessId) filter.businessId = req.businessId;

  const product = await Product.findOne(filter);
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  return sendSuccess(res, {
    message: 'Product retrieved',
    data: product,
  });
});

export const createProduct = asyncHandler(async (req, res) => {
  if (!req.businessId) {
    throw new ApiError(400, 'Business context is required to create a product');
  }

  const { syncToMeta = true, ...payload } = req.body;
  const existing = await Product.findOne({
    businessId: req.businessId,
    sku: payload.sku.toUpperCase(),
  });

  if (existing) {
    throw new ApiError(409, `Product with SKU "${payload.sku.toUpperCase()}" already exists`);
  }

  const product = await Product.create({
    ...payload,
    businessId: req.businessId,
    sku: payload.sku.toUpperCase(),
    metaSyncStatus: syncToMeta ? 'pending' : 'not_synced',
  });

  await recordAuditLog({
    businessId: req.businessId,
    actorUserId: req.user._id,
    actorRole: req.user.role,
    action: 'product.create',
    resourceType: 'Product',
    resourceId: product._id,
    req,
  });

  let metaSync = null;
  if (syncToMeta) {
    metaSync = await syncProductToMeta(product, req.businessId, { method: 'CREATE' });
  }

  const freshProduct = await Product.findById(product._id);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Product created successfully',
    data: {
      product: freshProduct,
      metaSync,
    },
  });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.businessId) filter.businessId = req.businessId;

  const { syncToMeta = true, ...updates } = req.body;
  if (updates.sku) updates.sku = updates.sku.toUpperCase();

  const product = await Product.findOneAndUpdate(
    filter,
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  await recordAuditLog({
    businessId: product.businessId,
    actorUserId: req.user._id,
    actorRole: req.user.role,
    action: 'product.update',
    resourceType: 'Product',
    resourceId: product._id,
    req,
  });

  let metaSync = null;
  if (syncToMeta) {
    metaSync = await syncProductToMeta(product, product.businessId, { method: 'UPDATE' });
  }

  const freshProduct = await Product.findById(product._id);

  return sendSuccess(res, {
    message: 'Product updated successfully',
    data: {
      product: freshProduct,
      metaSync,
    },
  });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.businessId) filter.businessId = req.businessId;

  const product = await Product.findOne(filter);
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  const metaDeleteResult = await deleteProductFromMeta(product, product.businessId);
  await Product.deleteOne({ _id: product._id });

  await recordAuditLog({
    businessId: product.businessId,
    actorUserId: req.user._id,
    actorRole: req.user.role,
    action: 'product.delete',
    resourceType: 'Product',
    resourceId: product._id,
    req,
    metadata: { sku: product.sku, metaDeleteResult },
  });

  return sendSuccess(res, {
    message: 'Product deleted successfully',
    data: {
      deletedProductId: product._id,
      metaSync: metaDeleteResult,
    },
  });
});
