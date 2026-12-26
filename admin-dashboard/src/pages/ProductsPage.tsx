import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Edit3,
  CheckCircle2,
  Clock,
  AlertTriangle,
  CloudOff,
  X,
} from 'lucide-react';
import { Product, CreateProductInput, productService } from '../services/product.service';

const SyncBadge: React.FC<{ status: Product['metaSyncStatus']; error?: string | null }> = ({
  status,
  error,
}) => {
  const styles = {
    synced: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    failed: 'bg-red-50 text-red-700 border-red-200',
    not_synced: 'bg-neutral-100 text-neutral-600 border-neutral-200',
  };

  const labels = {
    synced: 'Synced',
    pending: 'Pending',
    failed: 'Failed',
    not_synced: 'Not Synced',
  };

  const icons = {
    synced: <CheckCircle2 className="h-3 w-3" />,
    pending: <Clock className="h-3 w-3" />,
    failed: <AlertTriangle className="h-3 w-3" />,
    not_synced: <CloudOff className="h-3 w-3" />,
  };

  return (
    <div className="inline-flex flex-col gap-1">
      <span
        title={error || undefined}
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium w-fit ${styles[status]}`}
      >
        {icons[status]}
        {labels[status]}
      </span>
      {status === 'failed' && error && (
        <span className="text-[11px] text-red-600 max-w-[200px] truncate" title={error}>
          {error}
        </span>
      )}
    </div>
  );
};

export const ProductsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [syncFilter, setSyncFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [form, setForm] = useState({
    name: '',
    sku: '',
    description: '',
    brand: 'INMY',
    mrp: '',
    sellingPrice: '',
    stockQuantity: '10',
    imageUrl: '',
    productUrl: '',
    status: 'active' as 'active' | 'draft' | 'archived',
    syncToMeta: true,
  });

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000);
  };

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['products', search, syncFilter],
    queryFn: () =>
      productService.list({
        search: search || undefined,
        metaSyncStatus: syncFilter || undefined,
      }),
  });

  const { data: summary } = useQuery({
    queryKey: ['meta-sync-summary'],
    queryFn: productService.getSyncSummary,
  });

  const { data: metaConn } = useQuery({
    queryKey: ['meta-connection'],
    queryFn: productService.testMetaConnection,
    retry: false,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['meta-sync-summary'] });
  };

  const saveMutation = useMutation({
    mutationFn: async (payload: CreateProductInput) => {
      if (editingProduct) {
        return productService.update(editingProduct._id, payload);
      }
      return productService.create(payload);
    },
    onSuccess: () => {
      invalidateAll();
      setModalOpen(false);
      setEditingProduct(null);
      showToast('success', editingProduct ? 'Product updated & sync triggered' : 'Product created & sync triggered');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || 'Failed to save product');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: productService.remove,
    onSuccess: () => {
      invalidateAll();
      showToast('success', 'Product deleted from store and Meta Catalog');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || 'Failed to delete product');
    },
  });

  const retrySyncMutation = useMutation({
    mutationFn: productService.syncProduct,
    onSuccess: () => {
      invalidateAll();
      showToast('success', 'Product synchronized with Meta Catalog');
    },
    onError: (err: any) => {
      invalidateAll();
      showToast('error', err?.response?.data?.message || 'Meta Catalog sync failed');
    },
  });

  const syncAllMutation = useMutation({
    mutationFn: productService.syncAllProducts,
    onSuccess: (data) => {
      invalidateAll();
      showToast('success', `Bulk sync complete: ${data.synced}/${data.total} synced`);
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || 'Bulk sync failed');
    },
  });

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm({
      name: '',
      sku: '',
      description: '',
      brand: 'INMY',
      mrp: '',
      sellingPrice: '',
      stockQuantity: '10',
      imageUrl: '',
      productUrl: '',
      status: 'active',
      syncToMeta: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setForm({
      name: product.name,
      sku: product.sku,
      description: product.description || '',
      brand: product.brand || 'INMY',
      mrp: String(product.mrp),
      sellingPrice: String(product.sellingPrice),
      stockQuantity: String(product.stockQuantity),
      imageUrl: product.images?.[0]?.url || '',
      productUrl: product.productUrl || '',
      status: product.status,
      syncToMeta: true,
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveMutation.mutate({
      name: form.name.trim(),
      sku: form.sku.trim(),
      description: form.description.trim() || undefined,
      brand: form.brand.trim() || undefined,
      mrp: Number(form.mrp),
      sellingPrice: Number(form.sellingPrice),
      stockQuantity: Number(form.stockQuantity),
      status: form.status,
      images: form.imageUrl.trim() ? [{ url: form.imageUrl.trim(), isPrimary: true }] : [],
      productUrl: form.productUrl.trim() || undefined,
      syncToMeta: form.syncToMeta,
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
            Products &amp; Meta Catalog
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Products created or updated here automatically synchronize with your WhatsApp Commerce Catalog.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => syncAllMutation.mutate()}
            disabled={syncAllMutation.isPending}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 transition"
          >
            <RefreshCw className={`h-4 w-4 ${syncAllMutation.isPending ? 'animate-spin' : ''}`} />
            Sync All Products
          </button>
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 transition"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* Sync Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <p className="text-xs text-neutral-500">Total Products</p>
          <p className="text-xl font-semibold text-neutral-950 mt-1">{summary?.total ?? 0}</p>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <p className="text-xs text-emerald-600">Synced</p>
          <p className="text-xl font-semibold text-neutral-950 mt-1">{summary?.synced ?? 0}</p>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <p className="text-xs text-amber-600">Pending</p>
          <p className="text-xl font-semibold text-neutral-950 mt-1">{summary?.pending ?? 0}</p>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <p className="text-xs text-red-600">Failed</p>
          <p className="text-xl font-semibold text-neutral-950 mt-1">{summary?.failed ?? 0}</p>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-neutral-500">Meta API Status</p>
          <p className="text-sm font-medium mt-1.5 flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                metaConn?.connected ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {metaConn?.connected ? 'Connected' : metaConn?.configured ? 'Token/Catalog Error' : 'Catalog ID Needed'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, SKU, or brand..."
            className="w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-neutral-950 focus:outline-none"
          />
        </div>
        <select
          value={syncFilter}
          onChange={(e) => setSyncFilter(e.target.value)}
          className="rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-sm focus:border-neutral-950 focus:outline-none"
        >
          <option value="">All Sync Statuses</option>
          <option value="synced">Synced</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
          <option value="not_synced">Not Synced</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/70 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                <th className="py-3.5 px-4">Product</th>
                <th className="py-3.5 px-4">SKU</th>
                <th className="py-3.5 px-4">Price (INR)</th>
                <th className="py-3.5 px-4">Stock</th>
                <th className="py-3.5 px-4">Meta Sync</th>
                <th className="py-3.5 px-4">Last Synced</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-neutral-400">
                    Loading products...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-neutral-500">
                    No products found. Click <strong>Add Product</strong> to create your first product.
                  </td>
                </tr>
              ) : (
                products.map((product) => (
                  <tr key={product._id} className="hover:bg-neutral-50/60 transition">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        {product.images?.[0]?.url ? (
                          <img
                            src={product.images[0].url}
                            alt={product.name}
                            className="h-10 w-10 rounded-lg object-cover border border-neutral-200"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-lg bg-neutral-100 border border-neutral-200 flex items-center justify-center text-xs text-neutral-400">
                            No Img
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-neutral-950">{product.name}</p>
                          <p className="text-xs text-neutral-500">{product.brand || 'INMY'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-neutral-700">{product.sku}</td>
                    <td className="py-3.5 px-4 font-medium text-neutral-950">
                      ₹{product.sellingPrice.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 text-neutral-700">{product.stockQuantity}</td>
                    <td className="py-3.5 px-4">
                      <SyncBadge status={product.metaSyncStatus} error={product.metaSyncError} />
                    </td>
                    <td className="py-3.5 px-4 text-xs text-neutral-500">
                      {product.metaLastSyncedAt
                        ? new Date(product.metaLastSyncedAt).toLocaleString()
                        : '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => retrySyncMutation.mutate(product._id)}
                          disabled={retrySyncMutation.isPending}
                          title="Retry / Sync to Meta Catalog"
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Sync
                        </button>
                        <button
                          onClick={() => openEditModal(product)}
                          title="Edit product"
                          className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Delete "${product.name}"?`)) {
                              deleteMutation.mutate(product._id);
                            }
                          }}
                          title="Delete product"
                          className="p-1.5 rounded-lg text-neutral-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-neutral-200 max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-neutral-950">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button onClick={() => setModalOpen(false)} className="text-neutral-400 hover:text-neutral-950">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">Product Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">SKU *</label>
                  <input
                    required
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">MRP (₹) *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={form.mrp}
                    onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">Selling Price (₹) *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={form.sellingPrice}
                    onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">Stock *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={form.stockQuantity}
                    onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Public HTTPS Image URL (Required for Meta Catalog)
                </label>
                <input
                  type="url"
                  placeholder="https://example.com/product-image.jpg"
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">Brand</label>
                  <input
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as any })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-neutral-700 pt-1">
                <input
                  type="checkbox"
                  checked={form.syncToMeta}
                  onChange={(e) => setForm({ ...form, syncToMeta: e.target.checked })}
                  className="rounded border-neutral-300"
                />
                Automatically sync with Meta Commerce Catalog
              </label>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="rounded-xl bg-neutral-950 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60"
                >
                  {saveMutation.isPending ? 'Saving...' : editingProduct ? 'Update Product' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
