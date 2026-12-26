import { Product } from '../models/Product.js';
import { resolveMetaCatalogConfig } from '../config/metaConfig.js';
import {
  mapProductToMetaBatchItem,
  validateProductForMetaCatalog,
} from '../utils/metaCatalog.mapper.js';
import { logger } from '../utils/logger.js';

const REQUEST_TIMEOUT_MS = 15000;
const MAX_RETRIES = 3;
const BASE_BACKOFF_MS = 800;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const sanitizeMetaError = (errData) => {
  if (!errData) return 'Unknown Meta API error';
  const err = errData.error || errData;
  const code = err.code ? `[Code ${err.code}] ` : '';
  return `${code}${err.message || 'Meta Graph API request failed'}`;
};

/**
 * Executes a Meta Graph API request with timeout, rate-limit handling (429),
 * and exponential backoff retry for transient 5xx / network errors.
 * Never logs access tokens.
 */
export const callMetaGraphApi = async (
  url,
  { method = 'GET', accessToken, body = null, fetchImpl = fetch } = {}
) => {
  let attempt = 0;

  while (attempt <= MAX_RETRIES) {
    try {
      const headers = {
        Authorization: `Bearer ${accessToken}`,
      };
      const options = {
        method,
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      };

      if (body !== null) {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
      }

      const response = await fetchImpl(url, options);
      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = { raw: text };
      }

      if (response.ok) {
        return { ok: true, status: response.status, data };
      }

      const isRateLimited = response.status === 429 || data?.error?.code === 4 || data?.error?.code === 17;
      const isTransientServer = response.status >= 500;

      if ((isRateLimited || isTransientServer) && attempt < MAX_RETRIES) {
        const retryAfterHeader = Number(response.headers?.get?.('retry-after'));
        const delayMs = Number.isFinite(retryAfterHeader) && retryAfterHeader > 0
          ? retryAfterHeader * 1000
          : BASE_BACKOFF_MS * Math.pow(2, attempt);
        logger.warn('Meta Graph API transient error, retrying', {
          status: response.status,
          attempt: attempt + 1,
          delayMs,
        });
        await sleep(delayMs);
        attempt += 1;
        continue;
      }

      return {
        ok: false,
        status: response.status,
        error: sanitizeMetaError(data),
        data,
      };
    } catch (error) {
      if (attempt < MAX_RETRIES) {
        const delayMs = BASE_BACKOFF_MS * Math.pow(2, attempt);
        logger.warn('Meta Graph API network/timeout error, retrying', {
          message: error.message,
          attempt: attempt + 1,
          delayMs,
        });
        await sleep(delayMs);
        attempt += 1;
        continue;
      }
      return {
        ok: false,
        status: 503,
        error: error.message || 'Meta Graph API unreachable',
      };
    }
  }

  return { ok: false, status: 503, error: 'Exceeded maximum Meta API retry attempts' };
};

export const testMetaConnection = async (businessId, { fetchImpl = fetch } = {}) => {
  const config = await resolveMetaCatalogConfig(businessId);
  if (!config.accessToken) {
    return {
      connected: false,
      configured: false,
      message: 'META_ACCESS_TOKEN is not configured',
    };
  }

  const targetUrl = config.catalogId
    ? `${config.baseUrl}/${config.catalogId}?fields=id,name,product_count`
    : `${config.baseUrl}/me?fields=id,name`;

  const res = await callMetaGraphApi(targetUrl, {
    method: 'GET',
    accessToken: config.accessToken,
    fetchImpl,
  });

  if (!res.ok) {
    return {
      connected: false,
      configured: config.isConfigured,
      catalogId: config.catalogId,
      message: res.error,
    };
  }

  return {
    connected: true,
    configured: config.isConfigured,
    catalogId: config.catalogId,
    details: res.data,
  };
};

const lookupMetaProductId = async (config, retailerId, fetchImpl = fetch) => {
  const filter = encodeURIComponent(JSON.stringify({ retailer_id: { eq: retailerId } }));
  const url = `${config.baseUrl}/${config.catalogId}/products?filter=${filter}&fields=id,retailer_id`;
  const res = await callMetaGraphApi(url, {
    method: 'GET',
    accessToken: config.accessToken,
    fetchImpl,
  });

  if (res.ok && Array.isArray(res.data?.data) && res.data.data.length > 0) {
    return res.data.data[0].id;
  }
  return null;
};

export const syncProductToMeta = async (
  product,
  businessId,
  { method = 'UPDATE', fetchImpl = fetch } = {}
) => {
  const validation = validateProductForMetaCatalog(product);
  if (!validation.valid) {
    const errorMsg = validation.errors.join('; ');
    await Product.findByIdAndUpdate(product._id, {
      metaSyncStatus: 'failed',
      metaSyncError: errorMsg,
    });
    return { success: false, status: 'failed', error: errorMsg };
  }

  const config = await resolveMetaCatalogConfig(businessId);
  if (!config.isConfigured) {
    const errorMsg = 'Meta Catalog ID or Access Token is not configured';
    await Product.findByIdAndUpdate(product._id, {
      metaSyncStatus: 'pending',
      metaSyncError: errorMsg,
    });
    return { success: false, status: 'pending', error: errorMsg };
  }

  const batchItem = mapProductToMetaBatchItem(product, { method });
  const batchUrl = `${config.baseUrl}/${config.catalogId}/items_batch`;

  const res = await callMetaGraphApi(batchUrl, {
    method: 'POST',
    accessToken: config.accessToken,
    body: {
      item_type: 'PRODUCT_ITEM',
      allow_upsert: true,
      requests: [batchItem],
    },
    fetchImpl,
  });

  if (!res.ok) {
    await Product.findByIdAndUpdate(product._id, {
      metaSyncStatus: 'failed',
      metaSyncError: res.error,
    });
    logger.warn('Meta Catalog product sync failed', {
      productId: String(product._id),
      error: res.error,
    });
    return { success: false, status: 'failed', error: res.error };
  }

  const validationError = res.data?.validation_status?.[0]?.errors?.[0]?.message;
  if (validationError) {
    await Product.findByIdAndUpdate(product._id, {
      metaSyncStatus: 'failed',
      metaSyncError: validationError,
    });
    return { success: false, status: 'failed', error: validationError };
  }

  let metaCatalogProductId = product.metaCatalogProductId || null;
  if (!metaCatalogProductId) {
    metaCatalogProductId = await lookupMetaProductId(config, String(product._id), fetchImpl);
  }

  const now = new Date();
  await Product.findByIdAndUpdate(product._id, {
    metaCatalogProductId,
    metaSyncStatus: 'synced',
    metaLastSyncedAt: now,
    metaSyncError: null,
  });

  return {
    success: true,
    status: 'synced',
    metaCatalogProductId,
    syncedAt: now,
    handles: res.data?.handles || [],
  };
};

export const deleteProductFromMeta = async (product, businessId, { fetchImpl = fetch } = {}) => {
  const config = await resolveMetaCatalogConfig(businessId);
  if (!config.isConfigured) {
    return { success: false, status: 'skipped', error: 'Meta Catalog not configured' };
  }

  const batchItem = mapProductToMetaBatchItem(product, { method: 'DELETE' });
  const batchUrl = `${config.baseUrl}/${config.catalogId}/items_batch`;

  const res = await callMetaGraphApi(batchUrl, {
    method: 'POST',
    accessToken: config.accessToken,
    body: {
      item_type: 'PRODUCT_ITEM',
      requests: [batchItem],
    },
    fetchImpl,
  });

  if (!res.ok) {
    logger.warn('Meta Catalog product delete failed', {
      productId: String(product._id),
      error: res.error,
    });
    return { success: false, status: 'failed', error: res.error };
  }

  return { success: true, status: 'deleted', handles: res.data?.handles || [] };
};

export const syncAllProductsToMeta = async (businessId, { fetchImpl = fetch } = {}) => {
  const config = await resolveMetaCatalogConfig(businessId);
  if (!config.isConfigured) {
    return {
      success: false,
      total: 0,
      synced: 0,
      failed: 0,
      message: 'Meta Catalog ID or Access Token is not configured',
    };
  }

  const products = await Product.find({ businessId, status: { $ne: 'archived' } });
  if (products.length === 0) {
    return { success: true, total: 0, synced: 0, failed: 0, errors: [] };
  }

  const validProducts = [];
  const errors = [];

  for (const prod of products) {
    const check = validateProductForMetaCatalog(prod);
    if (!check.valid) {
      const msg = check.errors.join('; ');
      await Product.findByIdAndUpdate(prod._id, {
        metaSyncStatus: 'failed',
        metaSyncError: msg,
      });
      errors.push({ productId: prod._id, sku: prod.sku, error: msg });
    } else {
      validProducts.push(prod);
    }
  }

  const CHUNK_SIZE = 50;
  let syncedCount = 0;

  for (let i = 0; i < validProducts.length; i += CHUNK_SIZE) {
    const chunk = validProducts.slice(i, i + CHUNK_SIZE);
    const requests = chunk.map((p) => mapProductToMetaBatchItem(p, { method: 'UPDATE' }));

    const res = await callMetaGraphApi(`${config.baseUrl}/${config.catalogId}/items_batch`, {
      method: 'POST',
      accessToken: config.accessToken,
      body: {
        item_type: 'PRODUCT_ITEM',
        allow_upsert: true,
        requests,
      },
      fetchImpl,
    });

    if (res.ok) {
      const now = new Date();
      const ids = chunk.map((p) => p._id);
      await Product.updateMany(
        { _id: { $in: ids } },
        { $set: { metaSyncStatus: 'synced', metaLastSyncedAt: now, metaSyncError: null } }
      );
      syncedCount += chunk.length;
    } else {
      const ids = chunk.map((p) => p._id);
      await Product.updateMany(
        { _id: { $in: ids } },
        { $set: { metaSyncStatus: 'failed', metaSyncError: res.error } }
      );
      chunk.forEach((p) => errors.push({ productId: p._id, sku: p.sku, error: res.error }));
    }
  }

  return {
    success: errors.length === 0,
    total: products.length,
    synced: syncedCount,
    failed: errors.length,
    errors,
  };
};
