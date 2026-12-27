import { Order, Customer, Payment } from '../models/index.js';
import { calculateServerOrderTotals } from '../services/razorpay.service.js';
import { recordAuditLog } from '../services/audit.service.js';
import { ApiError, sendSuccess, asyncHandler } from '../utils/apiResponse.js';

export const listOrders = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.businessId) filter.businessId = req.businessId;
  if (req.query.orderStatus) filter.orderStatus = req.query.orderStatus;
  if (req.query.paymentStatus) filter.paymentStatus = req.query.paymentStatus;
  if (req.query.channel) filter.channel = req.query.channel;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('customerId', 'name whatsappNumber phone email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
  ]);

  const orderIds = orders.map((o) => o._id);
  const payments = await Payment.find({ orderId: { $in: orderIds } })
    .sort({ createdAt: -1 })
    .lean();

  const paymentByOrder = new Map();
  for (const p of payments) {
    const key = String(p.orderId);
    if (!paymentByOrder.has(key)) paymentByOrder.set(key, p);
  }

  const enriched = orders.map((o) => ({
    ...o,
    latestPayment: paymentByOrder.get(String(o._id)) || null,
  }));

  return sendSuccess(res, {
    message: 'Orders retrieved',
    data: enriched,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

export const getOrderById = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.businessId) filter.businessId = req.businessId;

  const order = await Order.findOne(filter).populate('customerId', 'name whatsappNumber phone email');
  if (!order) {
    throw new ApiError(404, 'Order not found');
  }

  const payments = await Payment.find({ orderId: order._id }).sort({ createdAt: -1 });

  return sendSuccess(res, {
    message: 'Order retrieved',
    data: { order, payments },
  });
});

export const createOrder = asyncHandler(async (req, res) => {
  if (!req.businessId) {
    throw new ApiError(400, 'Business context is required');
  }

  const { customerId, items, channel = 'admin', deliveryAddress, notes } = req.body;

  const customer = await Customer.findOne({ _id: customerId, businessId: req.businessId });
  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  const totals = await calculateServerOrderTotals({
    businessId: req.businessId,
    items,
  });

  const prefix = totals.business.settings?.orderPrefix || 'ORD';
  const orderNumber = `${prefix}-${Date.now().toString().slice(-6)}`;

  const resolvedAddress = {
    name: deliveryAddress?.name || customer.name || 'Customer',
    phone: deliveryAddress?.phone || customer.whatsappNumber || customer.phone || '0000000000',
    line1: deliveryAddress?.line1 || 'Store Pickup / Direct Delivery',
    line2: deliveryAddress?.line2 || '',
    city: deliveryAddress?.city || 'Chennai',
    state: deliveryAddress?.state || 'Tamil Nadu',
    pinCode: deliveryAddress?.pinCode || '600001',
    country: deliveryAddress?.country || 'India',
  };

  const order = await Order.create({
    businessId: req.businessId,
    orderNumber,
    customerId: customer._id,
    items: totals.items,
    subtotal: totals.subtotal,
    tax: totals.tax,
    deliveryFee: totals.deliveryFee,
    totalAmount: totals.totalAmount,
    currency: totals.currency,
    paymentStatus: 'pending',
    orderStatus: 'payment_pending',
    channel,
    deliveryAddress: resolvedAddress,
    notes,
    timeline: [
      {
        status: 'payment_pending',
        note: 'Order created, awaiting payment confirmation',
        updatedBy: req.user._id,
      },
    ],
  });

  await recordAuditLog({
    businessId: req.businessId,
    actorUserId: req.user._id,
    actorRole: req.user.role,
    action: 'order.create',
    resourceType: 'Order',
    resourceId: order._id,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Order created successfully',
    data: order,
  });
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.businessId) filter.businessId = req.businessId;

  const { orderStatus, note } = req.body;
  const order = await Order.findOne(filter);
  if (!order) {
    throw new ApiError(404, 'Order not found');
  }

  order.orderStatus = orderStatus;
  order.timeline.push({
    status: orderStatus,
    note: note || `Status updated to ${orderStatus}`,
    updatedBy: req.user._id,
  });
  await order.save();

  return sendSuccess(res, {
    message: 'Order status updated',
    data: order,
  });
});
