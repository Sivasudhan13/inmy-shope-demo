import { api } from './api';

export interface CustomerRecord {
  _id: string;
  name?: string;
  whatsappNumber?: string;
  phone?: string;
  email?: string;
  totalOrders: number;
  totalPurchaseAmount: number;
  lastOrderDate?: string;
  lastInvoiceNumber?: string;
  lastInvoiceAmount?: number;
  lastInvoiceDate?: string;
  searchedKeywords: string[];
  interestedCategories: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageRecord {
  _id: string;
  direction: 'inbound' | 'outbound';
  senderType: 'customer' | 'bot' | 'agent';
  content: { text?: string };
  status: string;
  errorDetails?: string;
  createdAt: string;
}

export interface CustomerDetailResponse {
  customer: CustomerRecord;
  orders: Array<{
    _id: string;
    orderNumber: string;
    totalAmount: number;
    orderStatus: string;
    createdAt: string;
  }>;
  messages: ChatMessageRecord[];
}

export interface SendOfferPayload {
  audience: 'invoice_customers' | 'product_interest' | 'selected';
  productId?: string;
  keyword?: string;
  customerIds?: string[];
  offerTitle: string;
  offerMessage: string;
  discountCode?: string;
}

export const customerService = {
  async list(params?: { search?: string; segment?: string }): Promise<CustomerRecord[]> {
    const res = await api.get('/customers', { params });
    return res.data.data;
  },

  async getDetails(id: string): Promise<CustomerDetailResponse> {
    const res = await api.get(`/customers/${id}`);
    return res.data.data;
  },

  async create(payload: {
    name?: string;
    whatsappNumber: string;
    lastInvoiceNumber?: string;
    lastInvoiceAmount?: number;
    searchedKeywords?: string[];
  }): Promise<CustomerRecord> {
    const res = await api.post('/customers', payload);
    return res.data.data;
  },

  async recordInvoice(customerId: string, invoiceNumber: string, amount: number) {
    const res = await api.post(`/customers/${customerId}/invoice`, { invoiceNumber, amount });
    return res.data.data;
  },

  async sendOffer(payload: SendOfferPayload) {
    const res = await api.post('/customers/marketing/send-offer', payload);
    return res.data.data as {
      targeted: number;
      sent: number;
      failed: number;
    };
  },
};
