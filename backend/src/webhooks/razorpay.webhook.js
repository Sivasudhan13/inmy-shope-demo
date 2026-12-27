import { Router } from 'express';
import { Payment, Order, WebhookEvent } from '../models/index.js';
import { verifyRazorpayWebhookSignature } from '../services/razorpay.service.js';
import { finalizeVerifiedPayment } from '../controllers/payment.controller.js';
import { logger } from '../utils/logger.js';

const router = Router();

router.post('/', async (req, res) => {
  const signature = req.get('x-razorpay-signature');
  const isValid = verifyRazorpayWebhookSignature(req.rawBody, signature);

  if (!isValid) {
    logger.warn('Rejected Razorpay webhook with invalid signature');
    return res.status(401).json({ success: false, message: 'Invalid Razorpay webhook signature' });
  }

  const eventName = req.body?.event;
  const paymentEntity = req.body?.payload?.payment?.entity;
  const paymentLinkEntity = req.body?.payload?.payment_link?.entity;
  const externalEventId =
    req.get('x-razorpay-event-id') ||
    `${eventName}:${paymentEntity?.id || paymentLinkEntity?.id || Date.now()}`;

  // Duplicate webhook event prevention
  try {
    await WebhookEvent.create({
      source: 'razorpay',
      externalEventId,
      eventType: eventName,
      payload: req.body,
      processingStatus: 'received',
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(200).json({ status: 'duplicate_ignored' });
    }
    throw err;
  }

  try {
    if (eventName === 'payment.captured' && paymentEntity) {
      const payment = await Payment.findOne({
        $or: [
          { razorpayOrderId: paymentEntity.order_id },
          { razorpayPaymentId: paymentEntity.id },
        ],
      });
      if (payment) {
        await finalizeVerifiedPayment({
          payment,
          razorpayPaymentId: paymentEntity.id,
          rawGatewayResponse: paymentEntity,
        });
      }
    } else if (eventName === 'payment_link.paid' && paymentLinkEntity) {
      const payment = await Payment.findOne({
        razorpayPaymentLinkId: paymentLinkEntity.id,
      });
      if (payment) {
        await finalizeVerifiedPayment({
          payment,
          razorpayPaymentId: paymentEntity?.id || paymentLinkEntity.id,
          rawGatewayResponse: paymentLinkEntity,
        });
      }
    } else if (eventName === 'payment.failed' && paymentEntity) {
      const payment = await Payment.findOne({
        razorpayOrderId: paymentEntity.order_id,
      });
      if (payment && payment.status !== 'captured') {
        payment.status = 'failed';
        payment.razorpayPaymentId = paymentEntity.id;
        payment.rawGatewayResponse = paymentEntity;
        await payment.save();

        await Order.findByIdAndUpdate(payment.orderId, {
          paymentStatus: 'failed',
          $push: {
            timeline: {
              status: 'payment_failed',
              note: paymentEntity.error_description || 'Payment failed at Razorpay',
            },
          },
        });
      }
    }

    await WebhookEvent.updateOne(
      { source: 'razorpay', externalEventId },
      { $set: { processingStatus: 'processed', processedAt: new Date() } }
    );
  } catch (err) {
    logger.error('Error processing Razorpay webhook', { eventName, error: err.message });
    await WebhookEvent.updateOne(
      { source: 'razorpay', externalEventId },
      { $set: { processingStatus: 'failed', errorMessage: err.message } }
    );
  }

  return res.status(200).json({ status: 'ok' });
});

export default router;
