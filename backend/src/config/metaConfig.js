import { env } from './env.js';
import { Integration } from '../models/Integration.js';
import { decryptSecret } from '../utils/crypto.js';

export const META_GRAPH_BASE_URL = 'https://graph.facebook.com';

export const getMetaBaseUrl = (apiVersion = env.META_API_VERSION) => {
  return `${META_GRAPH_BASE_URL}/${apiVersion || 'v21.0'}`;
};

/**
 * Resolves Meta Commerce Catalog configuration for a business.
 * Prefers business-scoped Integration record (with encrypted token) and falls back to global env vars.
 * Never returns or logs raw secrets to clients.
 */
export const resolveMetaCatalogConfig = async (businessId) => {
  let catalogId = env.META_CATALOG_ID || null;
  let accessToken = env.META_ACCESS_TOKEN || null;
  let wabaId = env.WHATSAPP_BUSINESS_ACCOUNT_ID || null;
  let phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID || null;
  const apiVersion = env.META_API_VERSION || 'v21.0';

  if (businessId) {
    const integration = await Integration.findOne({
      businessId,
      provider: 'whatsapp',
    }).select('+whatsapp.encryptedAccessToken');

    if (integration?.whatsapp) {
      if (integration.whatsapp.catalogId) catalogId = integration.whatsapp.catalogId;
      if (integration.whatsapp.wabaId) wabaId = integration.whatsapp.wabaId;
      if (integration.whatsapp.phoneNumberId) phoneNumberId = integration.whatsapp.phoneNumberId;
      if (integration.whatsapp.encryptedAccessToken) {
        accessToken = decryptSecret(integration.whatsapp.encryptedAccessToken);
      }
    }
  }

  return {
    apiVersion,
    baseUrl: getMetaBaseUrl(apiVersion),
    catalogId,
    accessToken,
    wabaId,
    phoneNumberId,
    isConfigured: Boolean(catalogId && accessToken),
  };
};
