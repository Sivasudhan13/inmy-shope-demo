import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Building2, Package, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const DashboardPlaceholderPage: React.FC = () => {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="bg-white border border-neutral-200 rounded-2xl p-8 shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700 mb-4">
          <ShieldCheck className="h-3.5 w-3.5" />
          Authentication &amp; Meta Catalog Ready
        </div>
        <h1 className="text-2xl font-semibold text-neutral-950">Welcome, {user?.name}</h1>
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
          <Link
            to="/products"
            className="rounded-xl border border-neutral-950 bg-neutral-950 text-white p-4 flex items-center justify-between hover:bg-neutral-800 transition"
          >
            <div>
              <p className="text-xs text-neutral-300 uppercase tracking-wider">Catalog Sync</p>
              <p className="mt-1 text-sm font-semibold flex items-center gap-1.5">
                <Package className="h-4 w-4" />
                Manage Products
              </p>
            </div>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
};
