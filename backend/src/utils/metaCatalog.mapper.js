const FALLBACK_STORE_URL = 'https://inmy-shope-demo.vercel.app';

export const isValidHttpsUrl = (value) => {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export const getPrimaryImageUrl = (product) => {
  if (!product?.images || product.images.length === 0) return null;
  const primary = product.images.find((img) => img.isPrimary) || product.images[0];
  return primary?.url || null;
};

export const resolveProductAvailability = (product) => {
  if (!product) return 'out of stock';
  const hasStock = Number(product.stockQuantity || 0) > 0;
  const isActive = product.status === 'active';
  const isAvailable = product.isAvailable !== false;
  return hasStock && isActive && isAvailable ? 'in stock' : 'out of stock';
};

export const resolveProductUrl = (product, storeBaseUrl = FALLBACK_STORE_URL) => {
  if (isValidHttpsUrl(product?.productUrl)) {
    return product.productUrl.trim();
  }
  const base = (storeBaseUrl || FALLBACK_STORE_URL).replace(/\/+$/, '');
  const slugPart = encodeURIComponent(product?.sku || String(product?._id || 'item'));
  return `${base}/products/${slugPart}`;
};

/**
 * Validates that a MongoDB product has the required fields for Meta Commerce Catalog.
 */
export const validateProductForMetaCatalog = (product) => {
  const errors = [];
  if (!product?._id) errors.push('Product ID is missing');
  if (!product?.name || !String(product.name).trim()) errors.push('Product name is required');
  if (product?.sellingPrice === undefined || product?.sellingPrice === null || Number(product.sellingPrice) < 0) {
    errors.push('Valid sellingPrice is required');
  }

  const imageUrl = getPrimaryImageUrl(product);
  if (!imageUrl) {
    errors.push('At least one product image URL is required for Meta Catalog');
  } else if (!isValidHttpsUrl(imageUrl)) {
    errors.push('Product image URL must be a publicly accessible HTTPS URL');
  }

  const productUrl = resolveProductUrl(product);
  if (!isValidHttpsUrl(productUrl)) {
    errors.push('Product URL must be a valid HTTPS URL');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};

/**
 * Maps a MongoDB Product document to Meta Commerce `items_batch` PRODUCT_ITEM payload.
 * Uses `id` as the unique `retailer_id` to prevent duplicates when `allow_upsert: true`.
 */
export const mapProductToMetaBatchItem = (product, { method = 'UPDATE', storeBaseUrl } = {}) => {
  const retailerId = String(product._id);

  if (method === 'DELETE') {
    return {
      method: 'DELETE',
      data: {
        id: retailerId,
      },
    };
  }

  const priceAmount = Number(product.sellingPrice ?? product.mrp ?? 0).toFixed(2);
  const imageUrl = getPrimaryImageUrl(product);
  const productUrl = resolveProductUrl(product, storeBaseUrl);

  return {
    method,
    data: {
      id: retailerId,
      title: String(product.name).trim().slice(0, 150),
      description: String(product.description || product.name).trim().slice(0, 5000),
      availability: resolveProductAvailability(product),
      condition: product.condition || 'new',
      price: `${priceAmount} INR`,
      link: productUrl,
      image_link: imageUrl,
      brand: String(product.brand || 'INMY').trim().slice(0, 100),
    },
  };
};
