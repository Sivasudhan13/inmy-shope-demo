import { Router } from 'express';
import { env } from '../config/env.js';
import { Integration } from '../models/Integration.js';
import { logger } from '../utils/logger.js';

const router = Router();

/**
 * Meta WhatsApp Cloud API Webhook Verification (GET)
 * Checks either business-level Integration verifyToken or global WHATSAPP_WEBHOOK_VERIFY_TOKEN.
 */
router.get('/', async (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode !== 'subscribe' || !token) {
    return res.status(403).send('Forbidden');
  }

  let isValid = Boolean(env.WHATSAPP_WEBHOOK_VERIFY_TOKEN && token === env.WHATSAPP_WEBHOOK_VERIFY_TOKEN);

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
 * Full message & shopping flow processing will be wired in Phase 4.
 */
router.post('/', (req, res) => {
  logger.info('WhatsApp webhook event received', {
    object: req.body?.object,
  });
  return res.status(200).send('EVENT_RECEIVED');
});

export default router;
