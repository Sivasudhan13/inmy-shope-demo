import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Megaphone,
  FileText,
  MessageSquare,
  Plus,
  X,
  Send,
  Tag,
  UserCheck,
} from 'lucide-react';
import { customerService, CustomerRecord } from '../services/customer.service';
import { productService } from '../services/product.service';

export const CustomersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState<'all' | 'invoice_customers' | 'searched_customers'>('all');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // 2-option marketing offer state
  const [offerAudience, setOfferAudience] = useState<'invoice_customers' | 'product_interest'>(
    'invoice_customers'
  );
  const [offerProductId, setOfferProductId] = useState('');
  const [offerKeyword, setOfferKeyword] = useState('');
  const [offerTitle, setOfferTitle] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const [discountCode, setDiscountCode] = useState('');

  // Add customer/invoice form
  const [newCustomer, setNewCustomer] = useState({
    name: '',
    whatsappNumber: '',
    lastInvoiceNumber: '',
    lastInvoiceAmount: '',
  });

  // Record invoice inside detail modal
  const [invoiceForm, setInvoiceForm] = useState({ invoiceNumber: '', amount: '' });

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000);
  };

  const { data: customers = [], isLoading } = useQuery({
    queryKey: ['customers', search, segment],
    queryFn: () =>
      customerService.list({
        search: search || undefined,
        segment: segment === 'all' ? undefined : segment,
      }),
    refetchInterval: 10000,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products-for-offer'],
    queryFn: () => productService.list(),
  });

  const { data: customerDetail, isLoading: detailLoading } = useQuery({
    queryKey: ['customer-detail', selectedCustomerId],
    queryFn: () => customerService.getDetails(selectedCustomerId!),
    enabled: Boolean(selectedCustomerId),
    refetchInterval: selectedCustomerId ? 4000 : false,
  });

  const sendOfferMutation = useMutation({
    mutationFn: customerService.sendOffer,
    onSuccess: (res) => {
      setOfferModalOpen(false);
      setOfferTitle('');
      setOfferMessage('');
      setDiscountCode('');
      queryClient.invalidateQueries({ queryKey: ['customer-detail'] });
      showToast(
        'success',
        `Marketing offer processed: ${res.sent}/${res.targeted} sent (${res.failed} failed)`
      );
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || 'Failed to send marketing offer');
    },
  });

  const createCustomerMutation = useMutation({
    mutationFn: customerService.create,
    onSuccess: () => {
      setAddModalOpen(false);
      setNewCustomer({ name: '', whatsappNumber: '', lastInvoiceNumber: '', lastInvoiceAmount: '' });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      showToast('success', 'Customer & invoice details saved');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || 'Failed to save customer');
    },
  });

  const recordInvoiceMutation = useMutation({
    mutationFn: ({ id, invoiceNumber, amount }: { id: string; invoiceNumber: string; amount: number }) =>
      customerService.recordInvoice(id, invoiceNumber, amount),
    onSuccess: () => {
      setInvoiceForm({ invoiceNumber: '', amount: '' });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['customer-detail', selectedCustomerId] });
      showToast('success', 'Invoice recorded on customer profile');
    },
  });

  const handleSendOffer = (e: React.FormEvent) => {
    e.preventDefault();
    sendOfferMutation.mutate({
      audience: offerAudience,
      productId: offerAudience === 'product_interest' && offerProductId ? offerProductId : undefined,
      keyword: offerAudience === 'product_interest' && offerKeyword.trim() ? offerKeyword.trim() : undefined,
      offerTitle: offerTitle.trim(),
      offerMessage: offerMessage.trim(),
      discountCode: discountCode.trim() || undefined,
    });
  };

  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    createCustomerMutation.mutate({
      name: newCustomer.name.trim() || undefined,
      whatsappNumber: newCustomer.whatsappNumber.trim(),
      lastInvoiceNumber: newCustomer.lastInvoiceNumber.trim() || undefined,
      lastInvoiceAmount: newCustomer.lastInvoiceAmount ? Number(newCustomer.lastInvoiceAmount) : undefined,
    });
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center justify-between ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-950 tracking-tight">
            Customers &amp; WhatsApp Marketing
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            View customer invoices, WhatsApp chat history, searched product categories, and send targeted offers.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50 transition"
          >
            <Plus className="h-4 w-4" />
            Add Customer / Invoice
          </button>
          <button
            onClick={() => setOfferModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 transition"
          >
            <Megaphone className="h-4 w-4" />
            Send Offer
          </button>
        </div>
      </div>

      {/* Segment Tabs + Search */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="inline-flex rounded-xl border border-neutral-200 bg-white p-1">
          {[
            { id: 'all', label: 'All Customers' },
            { id: 'invoice_customers', label: 'Invoice Customers' },
            { id: 'searched_customers', label: 'Searched Products' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSegment(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
                segment === tab.id
                  ? 'bg-neutral-950 text-white'
                  : 'text-neutral-600 hover:text-neutral-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, WhatsApp number, keyword, or invoice..."
            className="w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-neutral-950 focus:outline-none"
          />
        </div>
      </div>

      {/* Customer Table */}
      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/70 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                <th className="py-3.5 px-4">Customer &amp; Contact</th>
                <th className="py-3.5 px-4">Invoice &amp; Orders</th>
                <th className="py-3.5 px-4">Searched Keywords &amp; Categories</th>
                <th className="py-3.5 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-neutral-400">
                    Loading customers...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-neutral-500">
                    No customers found yet. Customers appear automatically when they message your WhatsApp Business number or when added manually.
                  </td>
                </tr>
              ) : (
                customers.map((cust: CustomerRecord) => (
                  <tr key={cust._id} className="hover:bg-neutral-50/60 transition">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-neutral-950">{cust.name || 'WhatsApp Customer'}</p>
                      <p className="text-xs font-mono text-neutral-500">
                        {cust.whatsappNumber || cust.phone || '—'}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      {cust.lastInvoiceNumber ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-medium text-emerald-700">
                            <FileText className="h-3 w-3" />
                            {cust.lastInvoiceNumber}
                          </span>
                          <p className="text-xs text-neutral-500 mt-1">
                            ₹{Number(cust.lastInvoiceAmount || cust.totalPurchaseAmount || 0).toLocaleString('en-IN')} &middot; {cust.totalOrders} orders
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-neutral-400">No invoice yet</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {(cust.searchedKeywords || []).map((kw) => (
                          <span
                            key={kw}
                            className="inline-flex items-center gap-1 rounded-full bg-neutral-100 border border-neutral-200 px-2.5 py-0.5 text-xs text-neutral-700"
                          >
                            <Tag className="h-2.5 w-2.5 text-neutral-400" />
                            {kw}
                          </span>
                        ))}
                        {(cust.interestedCategories || []).map((cat) => (
                          <span
                            key={cat}
                            className="inline-flex items-center rounded-full bg-neutral-950 text-white px-2.5 py-0.5 text-xs"
                          >
                            {cat}
                          </span>
                        ))}
                        {(!cust.searchedKeywords?.length && !cust.interestedCategories?.length) && (
                          <span className="text-xs text-neutral-400">—</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => setSelectedCustomerId(cust._id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Chat &amp; Invoices
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Two-Option Marketing Offer Modal */}
      {offerModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-neutral-200 max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-neutral-950">Send WhatsApp Marketing Offer</h2>
              <button onClick={() => setOfferModalOpen(false)} className="text-neutral-400 hover:text-neutral-950">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSendOffer} className="space-y-4">
              {/* Two Clear Audience Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setOfferAudience('invoice_customers')}
                  className={`text-left rounded-xl border p-3.5 transition ${
                    offerAudience === 'invoice_customers'
                      ? 'border-neutral-950 bg-neutral-950 text-white'
                      : 'border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50'
                  }`}
                >
                  <div className="flex items-center gap-2 font-medium text-sm">
                    <FileText className="h-4 w-4" />
                    Option 1: Invoice Buyers
                  </div>
                  <p
                    className={`text-xs mt-1 ${
                      offerAudience === 'invoice_customers' ? 'text-neutral-300' : 'text-neutral-500'
                    }`}
                  >
                    Send offers to customers who generated invoices/orders.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setOfferAudience('product_interest')}
                  className={`text-left rounded-xl border p-3.5 transition ${
                    offerAudience === 'product_interest'
                      ? 'border-neutral-950 bg-neutral-950 text-white'
                      : 'border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50'
                  }`}
                >
                  <div className="flex items-center gap-2 font-medium text-sm">
                    <UserCheck className="h-4 w-4" />
                    Option 2: Product Interest
                  </div>
                  <p
                    className={`text-xs mt-1 ${
                      offerAudience === 'product_interest' ? 'text-neutral-300' : 'text-neutral-500'
                    }`}
                  >
                    Target customers who searched for a specific product.
                  </p>
                </button>
              </div>

              {offerAudience === 'product_interest' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Select Product (Optional)
                    </label>
                    <select
                      value={offerProductId}
                      onChange={(e) => setOfferProductId(e.target.value)}
                      className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">All Searched Products</option>
                      {products.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name} (₹{p.sellingPrice})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Or Keyword / Category
                    </label>
                    <input
                      value={offerKeyword}
                      onChange={(e) => setOfferKeyword(e.target.value)}
                      placeholder="e.g. oil, rice, soap"
                      className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">Offer Title *</label>
                <input
                  required
                  value={offerTitle}
                  onChange={(e) => setOfferTitle(e.target.value)}
                  placeholder="Weekend 20% Off Special!"
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">Offer Message *</label>
                <textarea
                  required
                  rows={3}
                  value={offerMessage}
                  onChange={(e) => setOfferMessage(e.target.value)}
                  placeholder="Enjoy an exclusive discount on your next order with INMY Shop..."
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Promo / Coupon Code (Optional)
                </label>
                <input
                  value={discountCode}
                  onChange={(e) => setDiscountCode(e.target.value)}
                  placeholder="INMY20"
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm uppercase focus:border-neutral-950 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setOfferModalOpen(false)}
                  className="rounded-xl border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendOfferMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {sendOfferMutation.isPending ? 'Sending...' : 'Send Offer on WhatsApp'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Customer / Invoice Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-neutral-200 max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-neutral-950">Add Customer / Invoice</h2>
              <button onClick={() => setAddModalOpen(false)} className="text-neutral-400 hover:text-neutral-950">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">Customer Name</label>
                <input
                  value={newCustomer.name}
                  onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                  placeholder="Ravi Kumar"
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  WhatsApp Number (with country code) *
                </label>
                <input
                  required
                  value={newCustomer.whatsappNumber}
                  onChange={(e) => setNewCustomer({ ...newCustomer, whatsappNumber: e.target.value })}
                  placeholder="919876543210"
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">Invoice Number</label>
                  <input
                    value={newCustomer.lastInvoiceNumber}
                    onChange={(e) => setNewCustomer({ ...newCustomer, lastInvoiceNumber: e.target.value })}
                    placeholder="INV-1001"
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={newCustomer.lastInvoiceAmount}
                    onChange={(e) => setNewCustomer({ ...newCustomer, lastInvoiceAmount: e.target.value })}
                    placeholder="1250"
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-xl border border-neutral-200 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createCustomerMutation.isPending}
                  className="rounded-xl bg-neutral-950 px-4 py-2 text-sm font-medium text-white"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Detail (Chat + Invoices) Modal */}
      {selectedCustomerId && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-neutral-200 max-w-2xl w-full p-6 shadow-xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
              <div>
                <h2 className="text-lg font-semibold text-neutral-950">
                  {customerDetail?.customer?.name || 'WhatsApp Customer'}
                </h2>
                <p className="text-xs font-mono text-neutral-500">
                  {customerDetail?.customer?.whatsappNumber}
                </p>
              </div>
              <button
                onClick={() => setSelectedCustomerId(null)}
                className="text-neutral-400 hover:text-neutral-950"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailLoading ? (
              <div className="py-12 text-center text-sm text-neutral-400">Loading history...</div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-5 py-4">
                {/* Invoice Summary + Quick Add */}
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                      Invoice &amp; Order Details
                    </span>
                    <span className="text-xs font-medium text-neutral-950">
                      {customerDetail?.customer?.lastInvoiceNumber
                        ? `Last Invoice: ${customerDetail.customer.lastInvoiceNumber} (₹${customerDetail.customer.lastInvoiceAmount || 0})`
                        : 'No invoice recorded'}
                    </span>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (invoiceForm.invoiceNumber && invoiceForm.amount) {
                        recordInvoiceMutation.mutate({
                          id: selectedCustomerId,
                          invoiceNumber: invoiceForm.invoiceNumber,
                          amount: Number(invoiceForm.amount),
                        });
                      }
                    }}
                    className="flex gap-2"
                  >
                    <input
                      required
                      placeholder="Invoice # (e.g. INV-1002)"
                      value={invoiceForm.invoiceNumber}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, invoiceNumber: e.target.value })}
                      className="flex-1 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs"
                    />
                    <input
                      required
                      type="number"
                      min="0"
                      placeholder="Amount ₹"
                      value={invoiceForm.amount}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, amount: e.target.value })}
                      className="w-28 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Add Invoice
                    </button>
                  </form>
                </div>

                {/* Chat History */}
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-600 mb-3">
                    WhatsApp Chat History
                  </h3>
                  <div className="space-y-2.5 max-h-64 overflow-y-auto rounded-xl border border-neutral-200 p-3 bg-neutral-50/50">
                    {customerDetail?.messages?.length === 0 ? (
                      <p className="text-xs text-neutral-400 text-center py-6">No messages recorded yet.</p>
                    ) : (
                      customerDetail?.messages?.map((msg) => (
                        <div
                          key={msg._id}
                          className={`flex flex-col max-w-[85%] rounded-xl px-3.5 py-2 text-xs ${
                            msg.direction === 'inbound'
                              ? 'bg-white border border-neutral-200 text-neutral-900 self-start'
                              : 'bg-neutral-950 text-white self-end ml-auto'
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{msg.content?.text || '—'}</p>
                          {msg.status === 'failed' && msg.errorDetails && (
                            <p className="text-[10px] text-red-300 mt-1 border-t border-neutral-700 pt-1">
                              Meta Error: {msg.errorDetails}
                            </p>
                          )}
                          <span
                            className={`text-[10px] mt-1 ${
                              msg.direction === 'inbound' ? 'text-neutral-400' : 'text-neutral-300'
                            }`}
                          >
                            {msg.senderType} &middot; {msg.status} &middot; {new Date(msg.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
