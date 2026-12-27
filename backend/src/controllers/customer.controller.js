import {
  Customer,
  Order,
  Message,
  Conversation,
  Product,
} from '../models/index.js';
import { resolveMetaCatalogConfig } from '../config/metaConfig.js';
import { sendWhatsAppTextMessage } from '../services/whatsapp.message.service.js';
import { recordAuditLog } from '../services/audit.service.js';
import { ApiError, sendSuccess, asyncHandler } from '../utils/apiResponse.js';

export const listCustomers = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.businessId) filter.businessId = req.businessId;

  if (req.query.segment === 'invoice_customers') {
    filter.$or = [{ totalOrders: { $gt: 0 } }, { lastInvoiceNumber: { $exists: true, $ne: '' } }];
  } else if (req.query.segment === 'searched_customers') {
    filter['searchedKeywords.0'] = { $exists: true };
  }

  if (req.query.search) {
    const regex = { $regex: req.query.search, $options: 'i' };
    filter.$and = [
      ...(filter.$and || []),
      {
        $or: [
          { name: regex },
          { whatsappNumber: regex },
          { phone: regex },
          { searchedKeywords: regex },
          { lastInvoiceNumber: regex },
        ],
      },
    ];
  }

  const [customers, total] = await Promise.all([
    Customer.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit),
    Customer.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Customers retrieved',
    data: customers,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

export const getCustomerDetails = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.businessId) filter.businessId = req.businessId;

  const customer = await Customer.findOne(filter);
  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  const [orders, messages] = await Promise.all([
    Order.find({ businessId: customer.businessId, customerId: customer._id })
      .sort({ createdAt: -1 })
      .limit(20),
    Message.find({ businessId: customer.businessId, customerId: customer._id })
      .sort({ createdAt: -1 })
      .limit(50),
  ]);

  return sendSuccess(res, {
    message: 'Customer details retrieved',
    data: {
      customer,
      orders,
      messages: messages.reverse(),
    },
  });
});

export const createCustomer = asyncHandler(async (req, res) => {
  if (!req.businessId) {
    throw new ApiError(400, 'Business context is required');
  }

  const { name, whatsappNumber, email, lastInvoiceNumber, lastInvoiceAmount, searchedKeywords } =
    req.body;

  if (!whatsappNumber) {
    throw new ApiError(400, 'WhatsApp number is required');
  }

  const cleanNumber = String(whatsappNumber).replace(/[^\d]/g, '');
  const customer = await Customer.findOneAndUpdate(
    { businessId: req.businessId, whatsappNumber: cleanNumber },
    {
      $set: {
        name: name || undefined,
        phone: cleanNumber,
        email: email || undefined,
        ...(lastInvoiceNumber ? { lastInvoiceNumber, lastInvoiceDate: new Date() } : {}),
        ...(lastInvoiceAmount !== undefined
          ? {
              lastInvoiceAmount: Number(lastInvoiceAmount),
              totalPurchaseAmount: Number(lastInvoiceAmount),
              totalOrders: 1,
            }
          : {}),
      },
      ...(Array.isArray(searchedKeywords) && searchedKeywords.length > 0
        ? { $addToSet: { searchedKeywords: { $each: searchedKeywords } } }
        : {}),
    },
    { upsert: true, new: true }
  );

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Customer saved successfully',
    data: customer,
  });
});

export const recordCustomerInvoice = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.businessId) filter.businessId = req.businessId;

  const { invoiceNumber, amount } = req.body;
  if (!invoiceNumber || amount === undefined) {
    throw new ApiError(400, 'invoiceNumber and amount are required');
  }

  const customer = await Customer.findOneAndUpdate(
    filter,
    {
      $set: {
        lastInvoiceNumber: String(invoiceNumber).trim(),
        lastInvoiceAmount: Number(amount),
        lastInvoiceDate: new Date(),
        lastOrderDate: new Date(),
      },
      $inc: {
        totalOrders: 1,
        totalPurchaseAmount: Number(amount),
      },
    },
    { new: true }
  );

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  return sendSuccess(res, {
    message: 'Invoice recorded on customer profile',
    data: customer,
  });
});

export const sendMarketingOffer = asyncHandler(async (req, res) => {
  if (!req.businessId) {
    throw new ApiError(400, 'Business context is required');
  }

  const { audience, productId, keyword, offerTitle, offerMessage, discountCode, customerIds } =
    req.body;

  if (!offerTitle || !offerMessage) {
    throw new ApiError(400, 'offerTitle and offerMessage are required');
  }

  const customerFilter = {
    businessId: req.businessId,
    isBlocked: { $ne: true },
    whatsappNumber: { $exists: true, $ne: '' },
  };

  let product = null;
  if (productId) {
    product = await Product.findOne({ _id: productId, businessId: req.businessId });
  }

  if (audience === 'invoice_customers') {
    customerFilter.$or = [
      { totalOrders: { $gt: 0 } },
      { lastInvoiceNumber: { $exists: true, $ne: '' } },
    ];
  } else if (audience === 'product_interest') {
    const terms = [];
    if (keyword) terms.push(keyword.trim());
    if (product) {
      terms.push(product.name);
      if (product.brand) terms.push(product.brand);
      product.name
        .split(/\s+/)
        .filter((w) => w.length >= 3)
        .forEach((w) => terms.push(w));
    }

    if (terms.length > 0) {
      const regexList = terms.map((t) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
      customerFilter.$or = [
        { searchedKeywords: { $in: regexList } },
        { interestedCategories: { $in: regexList } },
      ];
    } else {
      customerFilter['searchedKeywords.0'] = { $exists: true };
    }
  } else if (audience === 'selected' && Array.isArray(customerIds) && customerIds.length > 0) {
    customerFilter._id = { $in: customerIds };
  } else {
    throw new ApiError(400, 'Invalid marketing audience');
  }

  const targets = await Customer.find(customerFilter).limit(50);
  if (targets.length === 0) {
    return sendSuccess(res, {
      message: 'No matching customers found for the selected audience',
      data: { targeted: 0, sent: 0, failed: 0, results: [] },
    });
  }

  const metaConfig = await resolveMetaCatalogConfig(req.businessId);
  if (!metaConfig.phoneNumberId || !metaConfig.accessToken) {
    throw new ApiError(
      400,
      'WhatsApp Phone Number ID or Access Token is not configured on the server'
    );
  }

  const results = [];
  let sentCount = 0;
  let failedCount = 0;

  for (const cust of targets) {
    const greeting = cust.name ? `Hi ${cust.name},` : 'Hi there,';
    const lines = [
      `${greeting}`,
      `*${offerTitle}*`,
      '',
      offerMessage,
      product
        ? `\n*Featured Product:* ${product.name} — ₹${Number(product.sellingPrice).toLocaleString('en-IN')}`
        : null,
      discountCode ? `\nUse Code: *${discountCode}*` : null,
      '\nReply to order now!',
    ];
    const text = lines.filter((l) => l !== null).join('\n');

    const sendRes = await sendWhatsAppTextMessage({
      phoneNumberId: metaConfig.phoneNumberId,
      accessToken: metaConfig.accessToken,
      to: cust.whatsappNumber,
      text,
      apiVersion: metaConfig.apiVersion,
    });

    const conv = await Conversation.findOneAndUpdate(
      { businessId: req.businessId, customerId: cust._id, channel: 'whatsapp' },
      {
        $set: { lastMessageAt: new Date(), lastMessagePreview: offerTitle },
        $setOnInsert: { businessId: req.businessId, customerId: cust._id, channel: 'whatsapp' },
      },
      { upsert: true, new: true }
    );

    await Message.create({
      businessId: req.businessId,
      conversationId: conv._id,
      customerId: cust._id,
      channel: 'whatsapp',
      direction: 'outbound',
      senderType: 'agent',
      senderUserId: req.user._id,
      externalMessageId: sendRes.data?.messages?.[0]?.id,
      messageType: 'text',
      content: { text },
      status: sendRes.ok ? 'sent' : 'failed',
      ...(sendRes.ok ? {} : { errorDetails: sendRes.error }),
    });

    if (sendRes.ok) sentCount += 1;
    else failedCount += 1;

    results.push({
      customerId: cust._id,
      whatsappNumber: cust.whatsappNumber,
      status: sendRes.ok ? 'sent' : 'failed',
      error: sendRes.ok ? null : sendRes.error,
    });
  }

  await recordAuditLog({
    businessId: req.businessId,
    actorUserId: req.user._id,
    actorRole: req.user.role,
    action: 'marketing.send_offer',
    resourceType: 'Customer',
    req,
    metadata: { audience, targeted: targets.length, sent: sentCount, failed: failedCount },
  });

  return sendSuccess(res, {
    message: `Offer campaign processed: ${sentCount}/${targets.length} sent`,
    data: {
      targeted: targets.length,
      sent: sentCount,
      failed: failedCount,
      results,
    },
  });
});
