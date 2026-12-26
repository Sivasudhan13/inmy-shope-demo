import { api } from './api';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'super_admin' | 'business_owner' | 'business_admin' | 'staff';
  permissions: string[];
  businessId: string | null;
  business: {
    id: string;
    name: string;
    slug: string;
    status: string;
  } | null;
  lastLoginAt?: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export const authService = {
  async login(email: string, password: string): Promise<LoginResponse> {
    const res = await api.post('/auth/login', { email, password });
    return res.data.data;
  },

  async logout(refreshToken?: string | null): Promise<void> {
    await api.post('/auth/logout', { refreshToken });
  },

  async getMe(): Promise<AuthUser> {
    const res = await api.get('/auth/me');
    return res.data.data.user;
  },

  async forgotPassword(email: string): Promise<{ message: string; resetToken?: string }> {
    const res = await api.post('/auth/forgot-password', { email });
    return {
      message: res.data.message,
      resetToken: res.data.data?.resetToken,
    };
  },

  async resetPassword(token: string, password: string): Promise<{ message: string }> {
    const res = await api.post('/auth/reset-password', { token, password });
    return { message: res.data.message };
  },

  async checkHealth(): Promise<{ status: string; database: string }> {
    const res = await api.get('/health');
    return {
      status: res.data.success ? 'online' : 'offline',
      database: res.data.database,
    };
  },
};
