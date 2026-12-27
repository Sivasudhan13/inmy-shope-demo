import crypto from 'crypto';
import { Router } from 'express';
import { env } from '../config/env.js';
import { Integration } from '../models/Integration.js';
import { Message } from '../models/Message.js';
import { handleIncomingWhatsAppMessage } from '../services/whatsapp.recommendation.service.js';
import { logger } from '../utils/logger.js';

const router = Router();

export const verifyMetaWebhookSignature = (rawBody, signatureHeader, appSecret) => {
  if (!appSecret || appSecret === 'placeholder_meta_app_secret') {
    return true;
  }
  if (!signatureHeader || !rawBody) {
    return false;
  }
  const [algo, receivedHash] = String(signatureHeader).split('=');
  if (algo !== 'sha256' || !receivedHash) {
    return false;
  }

  const expectedHash = crypto
    .createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHash, 'hex');
  const receivedBuf = Buffer.from(receivedHash, 'hex');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
};

/**
 * Meta WhatsApp Cloud API Webhook Verification (GET)
 */
router.get('/', async (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode !== 'subscribe' || !token) {
    return res.status(403).send('Forbidden');
  }

  let isValid = Boolean(
    env.WHATSAPP_WEBHOOK_VERIFY_TOKEN && token === env.WHATSAPP_WEBHOOK_VERIFY_TOKEN
  );

  if (!isValid) {
    const matchedIntegration = await Integration.findOne({
      provider: 'whatsapp',
      'whatsapp.webhookVerifyToken': String(token),
    }).select('_id');
    isValid = Boolean(matchedIntegration);
  }

  if (isValid) {
    logger.info('WhatsApp webhook verified successfully');
    return res.status(200).send(challenge);
  }

  logger.warn('WhatsApp webhook verification failed: token mismatch');
  return res.status(403).send('Verification token mismatch');
});

/**
 * Meta WhatsApp Cloud API Webhook Events (POST)
 */
router.post('/', async (req, res) => {
  const signature = req.get('x-hub-signature-256');
  const isValidSignature = verifyMetaWebhookSignature(
    req.rawBody,
    signature,
    env.META_APP_SECRET
  );

  if (!isValidSignature) {
    logger.warn('Rejected WhatsApp webhook with invalid X-Hub-Signature-256');
    return res.status(401).json({ success: false, message: 'Invalid webhook signature' });
  }

  // Acknowledge receipt immediately to prevent Meta webhook retries
  res.status(200).send('EVENT_RECEIVED');

  try {
    const body = req.body;
    if (body?.object !== 'whatsapp_business_account' || !Array.isArray(body.entry)) {
      return;
    }

    for (const entry of body.entry) {
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change?.value;
        if (!value) continue;

        // Handle incoming messages
        if (Array.isArray(value.messages)) {
          const contacts = Array.isArray(value.contacts) ? value.contacts : [];
          for (const message of value.messages) {
            const contact = contacts.find((c) => c.wa_id === message.from);
            const contactName = contact?.profile?.name || null;

            await handleIncomingWhatsAppMessage({
              value,
              message,
              contactName,
            }).catch((err) => {
              logger.error('Error processing incoming WhatsApp message', {
                messageId: message?.id,
                error: err.message,
              });
            });
          }
        }

        // Handle message status updates (sent / delivered / read / failed)
        if (Array.isArray(value.statuses)) {
          for (const st of value.statuses) {
            if (st.id && st.status) {
              await Message.updateOne(
                { externalMessageId: st.id },
                { $set: { status: st.status } }
              ).catch(() => {});
            }
          }
        }
      }
    }
  } catch (err) {
    logger.error('Unexpected error in WhatsApp webhook processor', { error: err.message });
  }
});

export default router;
