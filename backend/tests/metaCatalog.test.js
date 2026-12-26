import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {
  validateProductForMetaCatalog,
  mapProductToMetaBatchItem,
} from '../src/utils/metaCatalog.mapper.js';
import {
  callMetaGraphApi,
  testMetaConnection,
} from '../src/services/metaCatalog.service.js';

const sampleProduct = {
  _id: new mongoose.Types.ObjectId(),
  name: 'Classic Cotton Tee',
  sku: 'TEE-001',
  description: '100% organic cotton t-shirt',
  brand: 'INMY',
  mrp: 999,
  sellingPrice: 799,
  stockQuantity: 15,
  isAvailable: true,
  status: 'active',
  condition: 'new',
  images: [{ url: 'https://cdn.example.com/tee-001.jpg', isPrimary: true }],
  productUrl: 'https://inmy-shope-demo.vercel.app/products/TEE-001',
};

test('Mapper: validates and maps a valid product to Meta items_batch CREATE payload', () => {
  const validation = validateProductForMetaCatalog(sampleProduct);
  assert.equal(validation.valid, true);

  const batchItem = mapProductToMetaBatchItem(sampleProduct, { method: 'CREATE' });
  assert.equal(batchItem.method, 'CREATE');
  assert.equal(batchItem.data.id, String(sampleProduct._id));
  assert.equal(batchItem.data.title, 'Classic Cotton Tee');
  assert.equal(batchItem.data.price, '799.00 INR');
  assert.equal(batchItem.data.availability, 'in stock');
  assert.equal(batchItem.data.image_link, 'https://cdn.example.com/tee-001.jpg');
  assert.equal(batchItem.data.link, 'https://inmy-shope-demo.vercel.app/products/TEE-001');
  assert.equal(batchItem.data.condition, 'new');
});

test('Mapper: rejects non-HTTPS or missing image URL', () => {
  const badProduct = {
    ...sampleProduct,
    images: [{ url: 'http://insecure.example.com/img.jpg', isPrimary: true }],
  };
  const validation = validateProductForMetaCatalog(badProduct);
  assert.equal(validation.valid, false);
  assert.ok(validation.errors[0].includes('HTTPS'));
});

test('Mapper: maps out-of-stock product availability and DELETE payload', () => {
  const oosProduct = { ...sampleProduct, stockQuantity: 0 };
  const updateItem = mapProductToMetaBatchItem(oosProduct, { method: 'UPDATE' });
  assert.equal(updateItem.data.availability, 'out of stock');

  const deleteItem = mapProductToMetaBatchItem(sampleProduct, { method: 'DELETE' });
  assert.deepEqual(deleteItem, {
    method: 'DELETE',
    data: { id: String(sampleProduct._id) },
  });
});

test('Service: handles 429 rate-limit with retry and succeeds on next attempt', async () => {
  let calls = 0;
  const mockFetch = async () => {
    calls += 1;
    if (calls === 1) {
      return {
        ok: false,
        status: 429,
        headers: new Map([['retry-after', '0.01']]),
        text: async () => JSON.stringify({ error: { code: 4, message: 'Rate limit hit' } }),
      };
    }
    return {
      ok: true,
      status: 200,
      headers: new Map(),
      text: async () => JSON.stringify({ handles: ['handle_123'] }),
    };
  };

  const res = await callMetaGraphApi('https://graph.facebook.com/v21.0/123/items_batch', {
    method: 'POST',
    accessToken: 'test_token',
    body: { item_type: 'PRODUCT_ITEM', requests: [] },
    fetchImpl: mockFetch,
  });

  assert.equal(res.ok, true);
  assert.equal(calls, 2);
  assert.deepEqual(res.data.handles, ['handle_123']);
});

test('Service: invalid token returns sanitized error without leaking token', async () => {
  const mockFetch = async () => ({
    ok: false,
    status: 401,
    headers: new Map(),
    text: async () =>
      JSON.stringify({
        error: { code: 190, message: 'Invalid OAuth access token' },
      }),
  });

  const res = await callMetaGraphApi('https://graph.facebook.com/v21.0/me', {
    method: 'GET',
    accessToken: 'secret_invalid_token_xyz',
    fetchImpl: mockFetch,
  });

  assert.equal(res.ok, false);
  assert.equal(res.status, 401);
  assert.ok(res.error.includes('Invalid OAuth access token'));
  assert.ok(!res.error.includes('secret_invalid_token_xyz'));
});

test('Service: testMetaConnection reports gracefully when catalogId is missing or connected', async () => {
  const mockFetch = async () => ({
    ok: true,
    status: 200,
    headers: new Map(),
    text: async () => JSON.stringify({ id: '12345', name: 'INMY Test App' }),
  });

  const result = await testMetaConnection(null, { fetchImpl: mockFetch });
  assert.equal(result.connected, true);
  assert.equal(result.details.id, '12345');
});
