import crypto from 'crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env.js';
import { Product, Business } from '../models/index.js';
import { ApiError } from '../utils/apiResponse.js';

export const getRazorpayClient = () => {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new ApiError(500, 'Razorpay credentials are not configured on the server');
  }
  return new Razorpay({
    key_id: env.RAZORPAY_KEY_ID,
    key_secret: env.RAZORPAY_KEY_SECRET,
  });
};

/**
 * Verifies Razorpay Standard Checkout payment signature using HMAC-SHA256.
 */
export const verifyRazorpayPaymentSignature = ({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  keySecret = env.RAZORPAY_KEY_SECRET,
}) => {
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !keySecret) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const receivedBuf = Buffer.from(String(razorpaySignature), 'hex');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
};

/**
 * Verifies Razorpay Webhook signature using the raw request body and HMAC-SHA256.
 */
export const verifyRazorpayWebhookSignature = (
  rawBody,
  signatureHeader,
  webhookSecret = env.RAZORPAY_WEBHOOK_SECRET
) => {
  if (!webhookSecret || !signatureHeader || !rawBody) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const receivedBuf = Buffer.from(String(signatureHeader), 'hex');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
};

/**
 * Computes order totals strictly on the server from MongoDB product prices and quantities.
 * Never trusts frontend prices or totals.
 */
export const calculateServerOrderTotals = async ({ businessId, items }) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, 'At least one order item is required');
  }

  const business = await Business.findById(businessId);
  if (!business) {
    throw new ApiError(404, 'Business not found');
  }

  const productIds = items.map((i) => i.productId);
  const products = await Product.find({
    _id: { $in: productIds },
    businessId,
    status: { $ne: 'archived' },
  });

  const productMap = new Map(products.map((p) => [String(p._id), p]));
  const computedItems = [];
  let subtotal = 0;
  let totalTax = 0;

  for (const item of items) {
    const product = productMap.get(String(item.productId));
    if (!product) {
      throw new ApiError(404, `Product ${item.productId} not found for this business`);
    }
    const quantity = Math.max(1, parseInt(item.quantity, 10) || 1);
    const unitPrice = Number(product.sellingPrice);
    const lineSubtotal = unitPrice * quantity;
    const taxRate = Number(product.taxPercentage || business.taxInfo?.defaultTaxPercentage || 0);
    const lineTax = Number(((lineSubtotal * taxRate) / 100).toFixed(2));
    const lineTotal = Number((lineSubtotal + lineTax).toFixed(2));

    subtotal += lineSubtotal;
    totalTax += lineTax;

    computedItems.push({
      productId: product._id,
      sku: product.sku,
      name: product.name,
      imageUrl: product.images?.[0]?.url || undefined,
      quantity,
      unitPrice,
      discount: 0,
      tax: lineTax,
      totalPrice: lineTotal,
    });
  }

  subtotal = Number(subtotal.toFixed(2));
  totalTax = Number(totalTax.toFixed(2));

  const freeThreshold = Number(business.settings?.freeDeliveryThreshold || 0);
  const defaultFee = Number(business.settings?.defaultDeliveryFee || 0);
  const deliveryFee =
    freeThreshold > 0 && subtotal >= freeThreshold ? 0 : defaultFee;

  const totalAmount = Number((subtotal + totalTax + deliveryFee).toFixed(2));

  return {
    business,
    items: computedItems,
    subtotal,
    tax: totalTax,
    deliveryFee,
    totalAmount,
    currency: business.settings?.currency || 'INR',
  };
};

export const createRazorpayOrder = async ({ amountInr, currency = 'INR', receipt, notes = {} }) => {
  const client = getRazorpayClient();
  const amountPaise = Math.round(Number(amountInr) * 100);
  if (amountPaise < 100) {
    throw new ApiError(400, 'Minimum payable amount for Razorpay is ₹1.00');
  }

  return client.orders.create({
    amount: amountPaise,
    currency,
    receipt: String(receipt).slice(0, 40),
    notes,
  });
};

export const createRazorpayPaymentLink = async ({
  amountInr,
  currency = 'INR',
  customer,
  referenceId,
  description,
  callbackUrl,
}) => {
  const client = getRazorpayClient();
  const amountPaise = Math.round(Number(amountInr) * 100);
  if (amountPaise < 100) {
    throw new ApiError(400, 'Minimum payable amount for Razorpay is ₹1.00');
  }

  return client.paymentLink.create({
    amount: amountPaise,
    currency,
    accept_partial: false,
    reference_id: String(referenceId).slice(0, 40),
    description: String(description || 'INMY Shop Order Payment').slice(0, 200),
    customer: {
      name: customer?.name || 'Customer',
      ...(customer?.whatsappNumber ? { contact: `+${String(customer.whatsappNumber).replace(/^\+/, '')}` } : {}),
      ...(customer?.email ? { email: customer.email } : {}),
    },
    notify: {
      sms: false,
      email: false,
    },
    reminder_enable: false,
    ...(callbackUrl ? { callback_url: callbackUrl, callback_method: 'get' } : {}),
  });
};
