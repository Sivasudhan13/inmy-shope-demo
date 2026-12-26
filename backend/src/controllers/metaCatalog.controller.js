import { Product } from '../models/Product.js';
import { ApiError, sendSuccess, asyncHandler } from '../utils/apiResponse.js';
import {
  testMetaConnection,
  syncProductToMeta,
  deleteProductFromMeta,
  syncAllProductsToMeta,
} from '../services/metaCatalog.service.js';

export const checkConnection = asyncHandler(async (req, res) => {
  const result = await testMetaConnection(req.businessId);
  return sendSuccess(res, {
    message: result.connected ? 'Meta Catalog API connected' : 'Meta Catalog API connection check failed',
    data: result,
  });
});

export const syncSingleProduct = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.productId };
  if (req.businessId) filter.businessId = req.businessId;

  const product = await Product.findOne(filter);
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  const result = await syncProductToMeta(product, product.businessId, { method: 'CREATE' });
  const updatedProduct = await Product.findById(product._id);

  return sendSuccess(res, {
    statusCode: result.success ? 200 : 502,
    message: result.success ? 'Product synced to Meta Catalog' : `Sync failed: ${result.error}`,
    data: {
      product: updatedProduct,
      metaSync: result,
    },
  });
});

export const updateCatalogProduct = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.productId };
  if (req.businessId) filter.businessId = req.businessId;

  const product = await Product.findOne(filter);
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  const result = await syncProductToMeta(product, product.businessId, { method: 'UPDATE' });
  const updatedProduct = await Product.findById(product._id);

  return sendSuccess(res, {
    statusCode: result.success ? 200 : 502,
    message: result.success ? 'Product updated in Meta Catalog' : `Update failed: ${result.error}`,
    data: {
      product: updatedProduct,
      metaSync: result,
    },
  });
});

export const deleteCatalogProduct = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.productId };
  if (req.businessId) filter.businessId = req.businessId;

  const product = await Product.findOne(filter);
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  const result = await deleteProductFromMeta(product, product.businessId);
  if (result.success) {
    await Product.findByIdAndUpdate(product._id, {
      metaCatalogProductId: null,
      metaSyncStatus: 'not_synced',
      metaSyncError: null,
    });
  }

  return sendSuccess(res, {
    statusCode: result.success ? 200 : 502,
    message: result.success ? 'Product removed from Meta Catalog' : `Delete failed: ${result.error}`,
    data: result,
  });
});

export const syncAllProducts = asyncHandler(async (req, res) => {
  if (!req.businessId) {
    throw new ApiError(400, 'Business context is required for bulk sync');
  }

  const result = await syncAllProductsToMeta(req.businessId);
  return sendSuccess(res, {
    message: `Bulk sync completed (${result.synced}/${result.total} synced)`,
    data: result,
  });
});

export const getProductSyncStatus = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.productId };
  if (req.businessId) filter.businessId = req.businessId;

  const product = await Product.findOne(filter).select(
    'name sku metaCatalogProductId metaSyncStatus metaLastSyncedAt metaSyncError'
  );

  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  return sendSuccess(res, {
    message: 'Product sync status retrieved',
    data: product,
  });
});

export const getBusinessSyncSummary = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.businessId) filter.businessId = req.businessId;

  const [total, synced, pending, failed, notSynced] = await Promise.all([
    Product.countDocuments(filter),
    Product.countDocuments({ ...filter, metaSyncStatus: 'synced' }),
    Product.countDocuments({ ...filter, metaSyncStatus: 'pending' }),
    Product.countDocuments({ ...filter, metaSyncStatus: 'failed' }),
    Product.countDocuments({ ...filter, metaSyncStatus: 'not_synced' }),
  ]);

  return sendSuccess(res, {
    message: 'Catalog synchronization summary retrieved',
    data: {
      total,
      synced,
      pending,
      failed,
      notSynced,
    },
  });
});
