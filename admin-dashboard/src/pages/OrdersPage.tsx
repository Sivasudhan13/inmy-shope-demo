import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreditCard,
  Plus,
  Link2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  X,
} from 'lucide-react';
import { orderService, OrderRecord } from '../services/order.service';
import { customerService } from '../services/customer.service';
import { productService } from '../services/product.service';

declare global {
  interface Window {
    Razorpay: any;
  }
}

const PaymentBadge: React.FC<{ status: OrderRecord['paymentStatus'] }> = ({ status }) => {
  const styles: Record<string, string> = {
    paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    failed: 'bg-red-50 text-red-700 border-red-200',
    refunded: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  };
  const icons: Record<string, React.ReactNode> = {
    paid: <CheckCircle2 className="h-3 w-3" />,
    pending: <Clock className="h-3 w-3" />,
    failed: <AlertTriangle className="h-3 w-3" />,
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
        styles[status] || styles.pending
      }`}
    >
      {icons[status]}
      {status}
    </span>
  );
};

export const OrdersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [channel, setChannel] = useState<'admin' | 'whatsapp'>('admin');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 6000);
  };

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['orders'],
    queryFn: orderService.list,
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-select'],
    queryFn: () => customerService.list(),
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products-select'],
    queryFn: () => productService.list(),
  });

  const createOrderMutation = useMutation({
    mutationFn: orderService.create,
    onSuccess: () => {
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      showToast('success', 'Order created (totals computed on server). Click Pay Now to checkout.');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || 'Failed to create order');
    },
  });

  const paymentLinkMutation = useMutation({
    mutationFn: (orderId: string) => orderService.createPaymentLink(orderId, true),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      showToast(
        'success',
        res.whatsappSent
          ? `Payment link sent on WhatsApp: ${res.paymentUrl}`
          : `Payment link created: ${res.paymentUrl}`
      );
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || 'Failed to generate payment link');
    },
  });

  const handlePayNow = async (order: OrderRecord) => {
    try {
      if (!window.Razorpay) {
        showToast('error', 'Razorpay Checkout SDK failed to load. Please refresh.');
        return;
      }

      const checkoutData = await orderService.createRazorpayOrder(order._id);

      const options = {
        key: checkoutData.keyId,
        amount: checkoutData.amount,
        currency: checkoutData.currency,
        name: 'INMY Shop',
        description: `Order ${checkoutData.orderNumber}`,
        order_id: checkoutData.razorpayOrderId,
        prefill: {
          name: checkoutData.customer?.name || 'Customer',
          contact: checkoutData.customer?.contact || '',
          email: checkoutData.customer?.email || '',
        },
        theme: { color: '#0a0a0a' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await orderService.verifyRazorpayPayment(response);
            queryClient.invalidateQueries({ queryKey: ['orders'] });
            queryClient.invalidateQueries({ queryKey: ['customers'] });
            showToast(
              'success',
              `Payment verified! Order ${checkoutData.orderNumber} confirmed (${response.razorpay_payment_id}).`
            );
          } catch (verifyErr: any) {
            showToast(
              'error',
              verifyErr?.response?.data?.message || 'Payment signature verification failed'
            );
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp: any) => {
        showToast('error', resp?.error?.description || 'Payment failed');
      });
      rzp.open();
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Unable to initiate Razorpay Checkout');
    }
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !productId) return;
    createOrderMutation.mutate({
      customerId,
      items: [{ productId, quantity: Number(quantity) || 1 }],
      channel,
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
          <span className="break-all">{toast.message}</span>
          <button onClick={() => setToast(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-950 tracking-tight">
            Orders &amp; Razorpay Payments
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Server-calculated order totals with Razorpay Test Mode Checkout, UPI, Cards, and WhatsApp Payment Links.
          </p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 transition w-fit"
        >
          <Plus className="h-4 w-4" />
          Create Order
        </button>
      </div>

      {/* Orders Table */}
      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/70 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                <th className="py-3.5 px-4">Order #</th>
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Total (INR)</th>
                <th className="py-3.5 px-4">Payment Status</th>
                <th className="py-3.5 px-4">Razorpay Payment ID</th>
                <th className="py-3.5 px-4 text-right">Checkout / Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-neutral-400">
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-neutral-500">
                    No orders yet. Click <strong>Create Order</strong> to test Razorpay Checkout.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order._id} className="hover:bg-neutral-50/60 transition">
                    <td className="py-3.5 px-4">
                      <p className="font-mono text-xs font-semibold text-neutral-950">
                        {order.orderNumber}
                      </p>
                      <p className="text-[11px] text-neutral-500 uppercase">{order.channel}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-neutral-950">
                        {order.customerId?.name || 'Customer'}
                      </p>
                      <p className="text-xs font-mono text-neutral-500">
                        {order.customerId?.whatsappNumber || order.customerId?.phone || '—'}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-neutral-950">
                      ₹{Number(order.totalAmount).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4">
                      <PaymentBadge status={order.paymentStatus} />
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-neutral-600">
                      {order.latestPayment?.razorpayPaymentId || '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-2">
                        {order.paymentStatus !== 'paid' ? (
                          <>
                            <button
                              onClick={() => handlePayNow(order)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 transition"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Pay Now
                            </button>
                            <button
                              onClick={() => paymentLinkMutation.mutate(order._id)}
                              disabled={paymentLinkMutation.isPending}
                              title="Generate & send Razorpay Payment Link on WhatsApp"
                              className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition"
                            >
                              <Link2 className="h-3.5 w-3.5" />
                              WhatsApp Link
                            </button>
                          </>
                        ) : (
                          <span className="text-xs font-medium text-emerald-700">Confirmed</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Order Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-neutral-200 max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-neutral-950">Create Order</h2>
              <button onClick={() => setCreateOpen(false)} className="text-neutral-400 hover:text-neutral-950">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateOrder} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">Customer *</label>
                <select
                  required
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name || 'Customer'} ({c.whatsappNumber || c.phone})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">Product *</label>
                <select
                  required
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select product...</option>
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} — ₹{p.sellingPrice}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">Quantity *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">Channel</label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as any)}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="admin">Admin</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-neutral-200 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createOrderMutation.isPending}
                  className="rounded-xl bg-neutral-950 px-4 py-2 text-sm font-medium text-white"
                >
                  {createOrderMutation.isPending ? 'Creating...' : 'Create Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
