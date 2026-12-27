import {
  Business,
  Customer,
  Conversation,
  Integration,
  Message,
  WebhookEvent,
} from '../models/index.js';
import { resolveMetaCatalogConfig } from '../config/metaConfig.js';
import {
  isGreetingMessage,
  searchProductsByKeyword,
} from './productSearch.service.js';
import {
  sendWhatsAppTextMessage,
  sendWhatsAppImageMessage,
  sendWhatsAppProductListMessage,
  markWhatsAppMessageRead,
} from './whatsapp.message.service.js';
import { logger } from '../utils/logger.js';

const capitalizeWords = (str) =>
  str.replace(/\b\w/g, (c) => c.toUpperCase());

const resolveBusinessForPhoneNumberId = async (phoneNumberId) => {
  if (phoneNumberId) {
    const integration = await Integration.findOne({
      provider: 'whatsapp',
      'whatsapp.phoneNumberId': String(phoneNumberId),
    });
    if (integration?.businessId) {
      return integration.businessId;
    }
  }
  // Fallback to first active business when using global .env WhatsApp credentials
  const defaultBusiness = await Business.findOne({ status: 'active' }).sort({ createdAt: 1 });
  return defaultBusiness?._id || null;
};

const formatFallbackProductText = (keyword, products) => {
  const title = capitalizeWords(keyword);
  const lines = [`Here are our available *${title}* products:\n`];

  products.slice(0, 8).forEach((p, idx) => {
    const stockLabel = p.stockQuantity > 0 ? 'In Stock' : 'Out of Stock';
    lines.push(
      `${idx + 1}. *${p.name}*`,
      `   Price: ₹${Number(p.sellingPrice).toLocaleString('en-IN')} | ${stockLabel}`,
      p.description ? `   ${p.description.slice(0, 100)}` : null,
      ''
    );
  });

  return lines.filter((l) => l !== null).join('\n');
};

export const handleIncomingWhatsAppMessage = async ({
  value,
  message,
  contactName,
  fetchImpl = fetch,
}) => {
  const externalMessageId = message?.id;
  const fromNumber = message?.from;
  const incomingPhoneNumberId = value?.metadata?.phone_number_id;

  if (!externalMessageId || !fromNumber) {
    return { status: 'ignored', reason: 'Missing message id or sender number' };
  }

  // 1. Duplicate webhook event prevention
  try {
    await WebhookEvent.create({
      source: 'whatsapp',
      externalEventId: externalMessageId,
      eventType: message.type || 'message',
      payload: message,
      processingStatus: 'received',
    });
  } catch (err) {
    if (err.code === 11000) {
      logger.debug('Duplicate WhatsApp webhook event ignored', { externalMessageId });
      return { status: 'duplicate_ignored', externalMessageId };
    }
    throw err;
  }

  const businessId = await resolveBusinessForPhoneNumberId(incomingPhoneNumberId);
  if (!businessId) {
    logger.warn('No active business found for incoming WhatsApp message');
    return { status: 'ignored', reason: 'No active business found' };
  }

  const metaConfig = await resolveMetaCatalogConfig(businessId);
  const phoneNumberId = incomingPhoneNumberId || metaConfig.phoneNumberId;

  // 2. Upsert Customer & Conversation
  const customer = await Customer.findOneAndUpdate(
    { businessId, whatsappNumber: fromNumber },
    {
      $setOnInsert: { businessId, whatsappNumber: fromNumber, phone: fromNumber },
      ...(contactName ? { $set: { name: contactName } } : {}),
    },
    { upsert: true, new: true }
  );

  const incomingText =
    message.type === 'text'
      ? message.text?.body?.trim() || ''
      : message.type === 'interactive'
        ? message.interactive?.button_reply?.title ||
          message.interactive?.list_reply?.title ||
          ''
        : '';

  const conversation = await Conversation.findOneAndUpdate(
    { businessId, customerId: customer._id, channel: 'whatsapp' },
    {
      $set: {
        lastMessageAt: new Date(),
        lastMessagePreview: incomingText.slice(0, 300) || `[${message.type}]`,
        customerServiceWindowExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      $inc: { unreadCount: 1 },
      $setOnInsert: {
        businessId,
        customerId: customer._id,
        channel: 'whatsapp',
        handlingMode: 'bot',
      },
    },
    { upsert: true, new: true }
  );

  await Message.create({
    businessId,
    conversationId: conversation._id,
    customerId: customer._id,
    channel: 'whatsapp',
    direction: 'inbound',
    senderType: 'customer',
    externalMessageId,
    messageType: message.type === 'interactive' ? 'interactive' : 'text',
    content: { text: incomingText },
    status: 'received',
  });

  if (!phoneNumberId || !metaConfig.accessToken) {
    logger.warn('Cannot reply to WhatsApp: missing phoneNumberId or accessToken');
    return { status: 'skipped_reply', reason: 'WhatsApp credentials not configured' };
  }

  // Mark incoming message as read (non-blocking)
  markWhatsAppMessageRead({
    phoneNumberId,
    accessToken: metaConfig.accessToken,
    messageId: externalMessageId,
    apiVersion: metaConfig.apiVersion,
    fetchImpl,
  }).catch(() => {});

  let replyResult = null;
  let replySummary = '';

  // 3. Greeting vs Keyword Product Search
  if (!incomingText || isGreetingMessage(incomingText)) {
    const welcomeText =
      'Welcome to *INMY Shop*! 🛍️\n\nType any product name you are looking for (for example: *oil*, *rice*, *sugar*, *soap*, or *shampoo*) and I will show you our available products.';
    replyResult = await sendWhatsAppTextMessage({
      phoneNumberId,
      accessToken: metaConfig.accessToken,
      to: fromNumber,
      text: welcomeText,
      apiVersion: metaConfig.apiVersion,
      fetchImpl,
    });
    replySummary = welcomeText;
  } else {
    const searchResult = await searchProductsByKeyword({
      businessId,
      keyword: incomingText,
      limit: 10,
    });

    // Track searched keyword & matched brands/categories on the Customer profile for marketing
    const matchedBrands = [
      ...new Set(
        searchResult.products
          .map((p) => p.brand)
          .filter((b) => Boolean(b && b.trim()))
      ),
    ];
    await Customer.updateOne(
      { _id: customer._id },
      {
        $addToSet: {
          searchedKeywords: searchResult.keyword.toLowerCase(),
          ...(matchedBrands.length > 0
            ? { interestedCategories: { $each: matchedBrands } }
            : {}),
        },
      }
    );

    if (searchResult.products.length === 0) {
      const noMatchText = `Sorry, we couldn't find any products matching *"${incomingText}"* right now.\n\nTry searching with a simpler keyword like *oil*, *rice*, *soap*, or *shampoo*.`;
      replyResult = await sendWhatsAppTextMessage({
        phoneNumberId,
        accessToken: metaConfig.accessToken,
        to: fromNumber,
        text: noMatchText,
        apiVersion: metaConfig.apiVersion,
        fetchImpl,
      });
      replySummary = noMatchText;
    } else {
      const displayKeyword = capitalizeWords(searchResult.keyword);
      const headerText = `${displayKeyword} Products`.slice(0, 60);
      const bodyText = `Here are our available ${displayKeyword} Products!`;

      // Prefer WhatsApp Interactive Product List when catalogId & synced products exist
      let sentProductList = false;
      if (metaConfig.catalogId && searchResult.syncedProducts.length > 0) {
        const productItems = searchResult.syncedProducts.slice(0, 30).map((p) => ({
          product_retailer_id: String(p._id),
        }));

        replyResult = await sendWhatsAppProductListMessage({
          phoneNumberId,
          accessToken: metaConfig.accessToken,
          to: fromNumber,
          catalogId: metaConfig.catalogId,
          headerText,
          bodyText,
          footerText: 'INMY Shop',
          sections: [
            {
              title: displayKeyword.slice(0, 24),
              product_items: productItems,
            },
          ],
          apiVersion: metaConfig.apiVersion,
          fetchImpl,
        });

        if (replyResult.ok) {
          sentProductList = true;
          replySummary = `${bodyText} (${productItems.length} catalog items)`;
        } else {
          logger.warn('WhatsApp product_list failed, falling back to text/image', {
            error: replyResult.error,
          });
        }
      }

      // Fallback to text + primary product image if product_list wasn't used or failed
      if (!sentProductList) {
        const fallbackText = formatFallbackProductText(searchResult.keyword, searchResult.products);
        const firstImage = searchResult.products[0]?.images?.[0]?.url;

        if (firstImage && firstImage.startsWith('https://')) {
          replyResult = await sendWhatsAppImageMessage({
            phoneNumberId,
            accessToken: metaConfig.accessToken,
            to: fromNumber,
            imageUrl: firstImage,
            caption: fallbackText,
            apiVersion: metaConfig.apiVersion,
            fetchImpl,
          });
        } else {
          replyResult = await sendWhatsAppTextMessage({
            phoneNumberId,
            accessToken: metaConfig.accessToken,
            to: fromNumber,
            text: fallbackText,
            apiVersion: metaConfig.apiVersion,
            fetchImpl,
          });
        }
        replySummary = fallbackText;
      }
    }
  }

  // 4. Record outbound bot message & update WebhookEvent status
  const outboundExternalId = replyResult?.data?.messages?.[0]?.id || undefined;
  await Message.create({
    businessId,
    conversationId: conversation._id,
    customerId: customer._id,
    channel: 'whatsapp',
    direction: 'outbound',
    senderType: 'bot',
    externalMessageId: outboundExternalId,
    messageType: 'text',
    content: { text: replySummary },
    status: replyResult?.ok ? 'sent' : 'failed',
    ...(replyResult?.ok ? {} : { errorDetails: replyResult?.error }),
  });

  await WebhookEvent.updateOne(
    { source: 'whatsapp', externalEventId: externalMessageId },
    {
      $set: {
        businessId,
        processingStatus: replyResult?.ok ? 'processed' : 'failed',
        processedAt: new Date(),
        ...(replyResult?.ok ? {} : { errorMessage: replyResult?.error }),
      },
    }
  );

  return {
    status: replyResult?.ok ? 'replied' : 'reply_failed',
    keyword: incomingText,
    error: replyResult?.ok ? null : replyResult?.error,
  };
};
