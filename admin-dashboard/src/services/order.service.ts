import { api } from './api';

export interface OrderRecord {
  _id: string;
  orderNumber: string;
  customerId: {
    _id: string;
    name?: string;
    whatsappNumber?: string;
    phone?: string;
  };
  items: Array<{
    productId: string;
    name: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }>;
  subtotal: number;
  tax: number;
  deliveryFee: number;
  totalAmount: number;
  currency: string;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  orderStatus: string;
  channel: 'whatsapp' | 'instagram' | 'admin';
  latestPayment?: {
    _id: string;
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    paymentUrl?: string;
    status: string;
  } | null;
  createdAt: string;
}

export const orderService = {
  async list(): Promise<OrderRecord[]> {
    const res = await api.get('/orders');
    return res.data.data;
  },

  async create(payload: {
    customerId: string;
    items: Array<{ productId: string; quantity: number }>;
    channel?: 'whatsapp' | 'admin';
    notes?: string;
  }): Promise<OrderRecord> {
    const res = await api.post('/orders', payload);
    return res.data.data;
  },

  async createRazorpayOrder(orderId: string) {
    const res = await api.post('/payments/create-order', { orderId });
    return res.data.data as {
      keyId: string;
      razorpayOrderId: string;
      amount: number;
      currency: string;
      orderId: string;
      orderNumber: string;
      paymentId: string;
      customer: { name?: string; contact?: string; email?: string };
    };
  },

  async verifyRazorpayPayment(payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) {
    const res = await api.post('/payments/verify', payload);
    return res.data.data;
  },

  async createPaymentLink(orderId: string, sendToWhatsApp = true) {
    const res = await api.post('/payments/create-link', { orderId, sendToWhatsApp });
    return res.data.data as {
      paymentUrl: string;
      paymentLinkId: string;
      whatsappSent: boolean;
    };
  },
};
