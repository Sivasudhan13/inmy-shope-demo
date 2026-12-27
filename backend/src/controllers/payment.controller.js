import { Order, Payment, Customer, Message, Conversation } from '../models/index.js';
import { env } from '../config/env.js';
import { resolveMetaCatalogConfig } from '../config/metaConfig.js';
import {
  createRazorpayOrder,
  createRazorpayPaymentLink,
  verifyRazorpayPaymentSignature,
} from '../services/razorpay.service.js';
import { sendWhatsAppTextMessage } from '../services/whatsapp.message.service.js';
import { recordAuditLog } from '../services/audit.service.js';
import { ApiError, sendSuccess, asyncHandler } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

export const finalizeVerifiedPayment = async ({
  payment,
  razorpayPaymentId,
  rawGatewayResponse = null,
}) => {
  if (!payment) return { alreadyCaptured: false, order: null };

  // Idempotency guard for duplicate verification / webhook events
  if (payment.status === 'captured') {
    const existingOrder = await Order.findById(payment.orderId);
    return { alreadyCaptured: true, order: existingOrder };
  }

  payment.razorpayPaymentId = razorpayPaymentId;
  payment.status = 'captured';
  payment.verifiedAt = new Date();
  if (rawGatewayResponse) {
    payment.rawGatewayResponse = rawGatewayResponse;
  }
  await payment.save();

  const order = await Order.findById(payment.orderId);
  if (order) {
    order.paymentStatus = 'paid';
    order.orderStatus = 'paid';
    order.timeline.push({
      status: 'paid',
      note: `Payment verified via Razorpay (${razorpayPaymentId})`,
    });
    await order.save();

    // Update customer invoice & purchase summary
    const customer = await Customer.findByIdAndUpdate(
      order.customerId,
      {
        $set: {
          lastInvoiceNumber: order.orderNumber,
          lastInvoiceAmount: order.totalAmount,
          lastInvoiceDate: new Date(),
          lastOrderDate: new Date(),
        },
        $inc: {
          totalOrders: 1,
          totalPurchaseAmount: order.totalAmount,
        },
      },
      { new: true }
    );

    // Send WhatsApp order confirmation if customer has a WhatsApp number
    if (customer?.whatsappNumber) {
      const metaConfig = await resolveMetaCatalogConfig(order.businessId);
      if (metaConfig.phoneNumberId && metaConfig.accessToken) {
        const confirmText =
          `✅ *Order Confirmed — INMY Shop*\n\n` +
          `Order ID: *${order.orderNumber}*\n` +
          `Amount Paid: *₹${Number(order.totalAmount).toLocaleString('en-IN')}*\n` +
          `Payment ID: \`${razorpayPaymentId}\`\n\n` +
          `Thank you for shopping with us! Your order is now being processed.`;

        const sendRes = await sendWhatsAppTextMessage({
          phoneNumberId: metaConfig.phoneNumberId,
          accessToken: metaConfig.accessToken,
          to: customer.whatsappNumber,
          text: confirmText,
          apiVersion: metaConfig.apiVersion,
        });

        const conv = await Conversation.findOneAndUpdate(
          { businessId: order.businessId, customerId: customer._id, channel: 'whatsapp' },
          {
            $set: {
              lastMessageAt: new Date(),
              lastMessagePreview: `Order Confirmed: ${order.orderNumber}`,
            },
            $setOnInsert: {
              businessId: order.businessId,
              customerId: customer._id,
              channel: 'whatsapp',
            },
          },
          { upsert: true, new: true }
        );

        await Message.create({
          businessId: order.businessId,
          conversationId: conv._id,
          customerId: customer._id,
          channel: 'whatsapp',
          direction: 'outbound',
          senderType: 'bot',
          externalMessageId: sendRes.data?.messages?.[0]?.id,
          messageType: 'text',
          content: { text: confirmText },
          status: sendRes.ok ? 'sent' : 'failed',
        }).catch(() => {});
      }
    }
  }

  return { alreadyCaptured: false, order };
};

export const listPayments = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.businessId) filter.businessId = req.businessId;
  if (req.query.status) filter.status = req.query.status;

  const payments = await Payment.find(filter)
    .populate('orderId', 'orderNumber totalAmount orderStatus paymentStatus')
    .populate('customerId', 'name whatsappNumber')
    .sort({ createdAt: -1 })
    .limit(50);

  return sendSuccess(res, {
    message: 'Payments retrieved',
    data: payments,
  });
});

export const createCheckoutOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.body;
  if (!orderId) {
    throw new ApiError(400, 'orderId is required');
  }

  const filter = { _id: orderId };
  if (req.businessId) filter.businessId = req.businessId;

  const order = await Order.findOne(filter).populate('customerId', 'name whatsappNumber email');
  if (!order) {
    throw new ApiError(404, 'Order not found');
  }
  if (order.paymentStatus === 'paid') {
    throw new ApiError(400, 'Order is already paid');
  }

  // Always use server-computed order.totalAmount
  const rzpOrder = await createRazorpayOrder({
    amountInr: order.totalAmount,
    currency: order.currency || 'INR',
    receipt: order.orderNumber,
    notes: {
      orderId: String(order._id),
      businessId: String(order.businessId),
      orderNumber: order.orderNumber,
    },
  });

  const payment = await Payment.create({
    businessId: order.businessId,
    orderId: order._id,
    customerId: order.customerId._id,
    gateway: 'razorpay',
    razorpayOrderId: rzpOrder.id,
    amount: order.totalAmount,
    currency: order.currency || 'INR',
    status: 'created',
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Razorpay order created',
    data: {
      keyId: env.RAZORPAY_KEY_ID,
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      orderId: order._id,
      orderNumber: order.orderNumber,
      paymentId: payment._id,
      customer: {
        name: order.customerId?.name || order.deliveryAddress?.name,
        contact: order.customerId?.whatsappNumber || order.deliveryAddress?.phone,
        email: order.customerId?.email || undefined,
      },
    },
  });
});

export const verifyPayment = asyncHandler(async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  const isValid = verifyRazorpayPaymentSignature({
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
    razorpaySignature: razorpay_signature,
  });

  if (!isValid) {
    logger.warn('Razorpay signature verification failed', { razorpayOrderId: razorpay_order_id });
    throw new ApiError(400, 'Invalid payment signature');
  }

  const filter = { razorpayOrderId: razorpay_order_id };
  if (req.businessId) filter.businessId = req.businessId;

  const payment = await Payment.findOne(filter);
  if (!payment) {
    throw new ApiError(404, 'Payment record not found');
  }

  const { alreadyCaptured, order } = await finalizeVerifiedPayment({
    payment,
    razorpayPaymentId: razorpay_payment_id,
  });

  await recordAuditLog({
    businessId: payment.businessId,
    actorUserId: req.user._id,
    actorRole: req.user.role,
    action: 'payment.verify',
    resourceType: 'Payment',
    resourceId: payment._id,
    req,
    metadata: { razorpay_order_id, razorpay_payment_id, alreadyCaptured },
  });

  return sendSuccess(res, {
    message: alreadyCaptured ? 'Payment already verified' : 'Payment verified and order confirmed',
    data: {
      payment,
      order,
    },
  });
});

export const createAndSendPaymentLink = asyncHandler(async (req, res) => {
  const { orderId, sendToWhatsApp = true } = req.body;
  if (!orderId) {
    throw new ApiError(400, 'orderId is required');
  }

  const filter = { _id: orderId };
  if (req.businessId) filter.businessId = req.businessId;

  const order = await Order.findOne(filter).populate('customerId', 'name whatsappNumber email');
  if (!order) {
    throw new ApiError(404, 'Order not found');
  }
  if (order.paymentStatus === 'paid') {
    throw new ApiError(400, 'Order is already paid');
  }

  const linkRes = await createRazorpayPaymentLink({
    amountInr: order.totalAmount,
    currency: order.currency || 'INR',
    customer: order.customerId,
    referenceId: order.orderNumber,
    description: `Payment for Order ${order.orderNumber} - INMY Shop`,
  });

  const payment = await Payment.create({
    businessId: order.businessId,
    orderId: order._id,
    customerId: order.customerId._id,
    gateway: 'razorpay',
    razorpayPaymentLinkId: linkRes.id,
    paymentUrl: linkRes.short_url,
    amount: order.totalAmount,
    currency: order.currency || 'INR',
    status: 'pending',
  });

  let whatsappSent = false;
  if (sendToWhatsApp && order.customerId?.whatsappNumber) {
    const metaConfig = await resolveMetaCatalogConfig(order.businessId);
    if (metaConfig.phoneNumberId && metaConfig.accessToken) {
      const msgText =
        `💳 *Complete Your Payment — INMY Shop*\n\n` +
        `Order: *${order.orderNumber}*\n` +
        `Amount: *₹${Number(order.totalAmount).toLocaleString('en-IN')}*\n\n` +
        `Pay securely via UPI, Card, or Netbanking:\n${linkRes.short_url}`;

      const sendRes = await sendWhatsAppTextMessage({
        phoneNumberId: metaConfig.phoneNumberId,
        accessToken: metaConfig.accessToken,
        to: order.customerId.whatsappNumber,
        text: msgText,
        apiVersion: metaConfig.apiVersion,
      });
      whatsappSent = Boolean(sendRes.ok);
    }
  }

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Payment link created successfully',
    data: {
      paymentUrl: linkRes.short_url,
      paymentLinkId: linkRes.id,
      paymentId: payment._id,
      whatsappSent,
    },
  });
});
