import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  extractSearchKeyword,
  isGreetingMessage,
} from '../src/services/productSearch.service.js';
import { sendWhatsAppProductListMessage } from '../src/services/whatsapp.message.service.js';
import { verifyMetaWebhookSignature } from '../src/webhooks/whatsapp.webhook.js';

test('Keyword extraction: detects greetings and extracts product keywords', () => {
  assert.equal(isGreetingMessage('Hi'), true);
  assert.equal(isGreetingMessage('hello!'), true);
  assert.equal(isGreetingMessage('oil'), false);

  assert.equal(extractSearchKeyword('I want to buy coconut oil please'), 'coconut oil');
  assert.equal(extractSearchKeyword('show me rice'), 'rice');
  assert.equal(extractSearchKeyword('shampoo'), 'shampoo');
});

test('WhatsApp message service: formats interactive product_list payload accurately', async () => {
  let capturedBody = null;
  let capturedUrl = null;

  const mockFetch = async (url, options) => {
    capturedUrl = url;
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      status: 200,
      headers: new Map(),
      text: async () => JSON.stringify({ messages: [{ id: 'wamid.test123' }] }),
    };
  };

  const res = await sendWhatsAppProductListMessage({
    phoneNumberId: '1234567890',
    accessToken: 'test_token',
    to: '919876543210',
    catalogId: '2722299824865569',
    headerText: 'Oil Products',
    bodyText: 'Here are our available Oil Products!',
    footerText: 'INMY Shop',
    sections: [
      {
        title: 'Oil',
        product_items: [{ product_retailer_id: 'prod_001' }, { product_retailer_id: 'prod_002' }],
      },
    ],
    apiVersion: 'v21.0',
    fetchImpl: mockFetch,
  });

  assert.equal(res.ok, true);
  assert.equal(capturedUrl, 'https://graph.facebook.com/v21.0/1234567890/messages');
  assert.equal(capturedBody.type, 'interactive');
  assert.equal(capturedBody.interactive.type, 'product_list');
  assert.equal(capturedBody.interactive.action.catalog_id, '2722299824865569');
  assert.deepEqual(capturedBody.interactive.action.sections[0].product_items, [
    { product_retailer_id: 'prod_001' },
    { product_retailer_id: 'prod_002' },
  ]);
});

test('Webhook security: verifies X-Hub-Signature-256 HMAC-SHA256', () => {
  const secret = 'my_real_meta_app_secret';
  const rawBody = Buffer.from(JSON.stringify({ object: 'whatsapp_business_account' }));
  const validSig =
    'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  assert.equal(verifyMetaWebhookSignature(rawBody, validSig, secret), true);
  assert.equal(verifyMetaWebhookSignature(rawBody, 'sha256=0000', secret), false);
  assert.equal(verifyMetaWebhookSignature(rawBody, undefined, secret), false);
});
