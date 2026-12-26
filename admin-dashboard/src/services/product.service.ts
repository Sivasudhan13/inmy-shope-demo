import { api } from './api';

export interface ProductImage {
  url: string;
  alt?: string;
  isPrimary?: boolean;
}

export interface Product {
  _id: string;
  name: string;
  sku: string;
  description?: string;
  brand?: string;
  mrp: number;
  sellingPrice: number;
  stockQuantity: number;
  isAvailable: boolean;
  status: 'active' | 'draft' | 'archived';
  images: ProductImage[];
  productUrl?: string;
  condition?: 'new' | 'refurbished' | 'used';
  metaCatalogProductId?: string | null;
  metaSyncStatus: 'synced' | 'pending' | 'failed' | 'not_synced';
  metaLastSyncedAt?: string | null;
  metaSyncError?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductInput {
  name: string;
  sku: string;
  description?: string;
  brand?: string;
  mrp: number;
  sellingPrice: number;
  stockQuantity: number;
  status?: 'active' | 'draft' | 'archived';
  images?: ProductImage[];
  productUrl?: string;
  condition?: 'new' | 'refurbished' | 'used';
  syncToMeta?: boolean;
}

export interface SyncSummary {
  total: number;
  synced: number;
  pending: number;
  failed: number;
  notSynced: number;
}

export const productService = {
  async list(params?: { search?: string; metaSyncStatus?: string }): Promise<Product[]> {
    const res = await api.get('/products', { params });
    return res.data.data;
  },

  async create(payload: CreateProductInput): Promise<{ product: Product; metaSync: unknown }> {
    const res = await api.post('/products', payload);
    return res.data.data;
  },

  async update(
    id: string,
    payload: Partial<CreateProductInput>
  ): Promise<{ product: Product; metaSync: unknown }> {
    const res = await api.put(`/products/${id}`, payload);
    return res.data.data;
  },

  async remove(id: string): Promise<void> {
    await api.delete(`/products/${id}`);
  },

  async syncProduct(productId: string) {
    const res = await api.post(`/meta-catalog/sync/${productId}`);
    return res.data;
  },

  async syncAllProducts() {
    const res = await api.post('/meta-catalog/sync-all');
    return res.data.data;
  },

  async getSyncSummary(): Promise<SyncSummary> {
    const res = await api.get('/meta-catalog/sync-status');
    return res.data.data;
  },

  async testMetaConnection() {
    const res = await api.get('/meta-catalog/test-connection');
    return res.data.data;
  },
};
