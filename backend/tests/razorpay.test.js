import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../src/services/razorpay.service.js';

test('Razorpay: verifies Checkout HMAC-SHA256 payment signature', () => {
  const keySecret = 'test_rzp_secret_12345';
  const orderId = 'order_Test123';
  const paymentId = 'pay_Test456';

  const validSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: validSignature,
      keySecret,
    }),
    true
  );

  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: '0'.repeat(64),
      keySecret,
    }),
    false
  );
});

test('Razorpay: verifies Webhook HMAC-SHA256 signature against rawBody', () => {
  const webhookSecret = 'whsec_test_999';
  const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: {} }));

  const validSig = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  assert.equal(verifyRazorpayWebhookSignature(rawBody, validSig, webhookSecret), true);
  assert.equal(verifyRazorpayWebhookSignature(rawBody, 'bad_sig', webhookSecret), false);
  assert.equal(
    verifyRazorpayWebhookSignature(Buffer.from('tampered'), validSig, webhookSecret),
    false
  );
});
