import React from 'react';
import { LogOut, ShieldCheck, Building2, ShoppingBag } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const DashboardPlaceholderPage: React.FC = () => {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="bg-white border-b border-neutral-200">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-neutral-950 text-white flex items-center justify-center">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <span className="font-semibold text-sm text-neutral-950">
              INMY Shopping Platform
            </span>
          </div>
          <button
            onClick={() => logout()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-10">
        <div className="bg-white border border-neutral-200 rounded-2xl p-8 shadow-sm">
          <div className="inline-flex items-center gap-2 rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700 mb-4">
            <ShieldCheck className="h-3.5 w-3.5" />
            Phase 1 Authentication Verified
          </div>
          <h1 className="text-2xl font-semibold text-neutral-950">
            Welcome, {user?.name}
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500">
            Your session is active and scoped with multi-business isolation.
          </p>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-neutral-200 p-4">
              <p className="text-xs text-neutral-500 uppercase tracking-wider">Role</p>
              <p className="mt-1 text-sm font-semibold text-neutral-950">{user?.role}</p>
            </div>
            <div className="rounded-xl border border-neutral-200 p-4">
              <p className="text-xs text-neutral-500 uppercase tracking-wider">Business</p>
              <p className="mt-1 text-sm font-semibold text-neutral-950 flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-neutral-400" />
                {user?.business?.name || 'Platform Super Admin'}
              </p>
            </div>
            <div className="rounded-xl border border-neutral-200 p-4">
              <p className="text-xs text-neutral-500 uppercase tracking-wider">Next Phase</p>
              <p className="mt-1 text-sm font-semibold text-neutral-950">
                Phase 2: Sidebar, Analytics &amp; Catalog
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
