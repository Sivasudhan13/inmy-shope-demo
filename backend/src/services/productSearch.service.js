import { Product, Category } from '../models/index.js';

const GREETING_WORDS = new Set([
  'hi',
  'hello',
  'hey',
  'hii',
  'helo',
  'namaste',
  'vanakkam',
  'start',
  'menu',
  'help',
]);

const STOP_WORDS = new Set([
  'i',
  'want',
  'need',
  'show',
  'me',
  'please',
  'pls',
  'do',
  'you',
  'have',
  'any',
  'looking',
  'for',
  'to',
  'in',
  'is',
  'can',
  'get',
  'buy',
  'order',
  'price',
  'of',
  'the',
  'a',
  'an',
  'some',
  'send',
  'give',
  'list',
  'products',
  'product',
  'items',
  'item',
  'available',
]);

export const isGreetingMessage = (rawText) => {
  if (!rawText || typeof rawText !== 'string') return false;
  const cleaned = rawText.toLowerCase().trim().replace(/[^a-z0-9\s]/g, '');
  if (GREETING_WORDS.has(cleaned)) return true;
  if (/^(hi|hello|hey)\b/.test(cleaned) && cleaned.includes('learning more')) return true;
  if (/^(hi|hello|hey)\s+(there|team|shop|store)$/.test(cleaned)) return true;
  return false;
};

export const extractSearchKeyword = (rawText) => {
  if (!rawText || typeof rawText !== 'string') return '';
  const tokens = rawText
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !STOP_WORDS.has(t));

  return tokens.join(' ').trim() || rawText.trim();
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const searchProductsByKeyword = async ({ businessId, keyword, limit = 10 }) => {
  const cleanKeyword = extractSearchKeyword(keyword);
  if (!cleanKeyword) {
    return { keyword: '', products: [], syncedProducts: [], unsyncedProducts: [] };
  }

  const regex = new RegExp(escapeRegex(cleanKeyword), 'i');

  const categoryFilter = { name: regex, status: 'active' };
  if (businessId) categoryFilter.businessId = businessId;
  const matchingCategories = await Category.find(categoryFilter).select('_id');
  const categoryIds = matchingCategories.map((c) => c._id);

  const productFilter = {
    status: 'active',
    isAvailable: { $ne: false },
    $or: [
      { name: regex },
      { description: regex },
      { brand: regex },
      { sku: regex },
      ...(categoryIds.length > 0 ? [{ categoryId: { $in: categoryIds } }] : []),
    ],
  };

  if (businessId) {
    productFilter.businessId = businessId;
  }

  const products = await Product.find(productFilter)
    .sort({ stockQuantity: -1, isBestSeller: -1, createdAt: -1 })
    .limit(limit);

  const syncedProducts = products.filter((p) => p.metaSyncStatus === 'synced');
  const unsyncedProducts = products.filter((p) => p.metaSyncStatus !== 'synced');

  return {
    keyword: cleanKeyword,
    products,
    syncedProducts,
    unsyncedProducts,
  };
};
