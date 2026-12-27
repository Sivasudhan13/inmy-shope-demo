import { getMetaBaseUrl } from '../config/metaConfig.js';
import { callMetaGraphApi } from './metaCatalog.service.js';

const buildMessagesUrl = (phoneNumberId, apiVersion) =>
  `${getMetaBaseUrl(apiVersion)}/${phoneNumberId}/messages`;

export const sendWhatsAppTextMessage = async ({
  phoneNumberId,
  accessToken,
  to,
  text,
  apiVersion,
  fetchImpl = fetch,
}) => {
  return callMetaGraphApi(buildMessagesUrl(phoneNumberId, apiVersion), {
    method: 'POST',
    accessToken,
    fetchImpl,
    body: {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: {
        preview_url: false,
        body: String(text).slice(0, 4096),
      },
    },
  });
};

export const sendWhatsAppImageMessage = async ({
  phoneNumberId,
  accessToken,
  to,
  imageUrl,
  caption,
  apiVersion,
  fetchImpl = fetch,
}) => {
  return callMetaGraphApi(buildMessagesUrl(phoneNumberId, apiVersion), {
    method: 'POST',
    accessToken,
    fetchImpl,
    body: {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'image',
      image: {
        link: imageUrl,
        ...(caption ? { caption: String(caption).slice(0, 1024) } : {}),
      },
    },
  });
};

/**
 * Sends a WhatsApp Interactive Multi-Product Message (`product_list`).
 * Requires catalogId and up to 30 product_retailer_id items across sections.
 */
export const sendWhatsAppProductListMessage = async ({
  phoneNumberId,
  accessToken,
  to,
  catalogId,
  headerText,
  bodyText,
  footerText,
  sections,
  apiVersion,
  fetchImpl = fetch,
}) => {
  return callMetaGraphApi(buildMessagesUrl(phoneNumberId, apiVersion), {
    method: 'POST',
    accessToken,
    fetchImpl,
    body: {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'interactive',
      interactive: {
        type: 'product_list',
        header: {
          type: 'text',
          text: String(headerText || 'Available Products').slice(0, 60),
        },
        body: {
          text: String(bodyText || 'Tap any product to view details and order.').slice(0, 1024),
        },
        ...(footerText ? { footer: { text: String(footerText).slice(0, 60) } } : {}),
        action: {
          catalog_id: catalogId,
          sections: sections.map((sec) => ({
            title: String(sec.title || 'Products').slice(0, 24),
            product_items: sec.product_items.slice(0, 30),
          })),
        },
      },
    },
  });
};

export const markWhatsAppMessageRead = async ({
  phoneNumberId,
  accessToken,
  messageId,
  apiVersion,
  fetchImpl = fetch,
}) => {
  return callMetaGraphApi(buildMessagesUrl(phoneNumberId, apiVersion), {
    method: 'POST',
    accessToken,
    fetchImpl,
    body: {
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: messageId,
    },
  });
};
