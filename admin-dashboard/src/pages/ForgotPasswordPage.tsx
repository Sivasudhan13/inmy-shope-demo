import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, CheckCircle2 } from 'lucide-react';
import { authService } from '../services/auth.service';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<{ message: string; resetToken?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const data = await authService.forgotPassword(email.trim());
      setResult(data);
    } catch {
      setError('Unable to process request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50 flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-white border border-neutral-200 rounded-2xl shadow-sm p-8">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-950 mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sign in
        </Link>

        <h1 className="text-xl font-semibold text-neutral-950">Reset your password</h1>
        <p className="mt-1.5 text-sm text-neutral-500">
          Enter your admin email address and we will generate a password reset token.
        </p>

        {result ? (
          <div className="mt-6 rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700 space-y-2">
            <div className="flex items-center gap-2 font-medium text-neutral-950">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>Request received</span>
            </div>
            <p>{result.message}</p>
            {result.resetToken && (
              <div className="pt-2">
                <p className="text-xs text-neutral-500 mb-1">Dev Reset Token:</p>
                <code className="block break-all rounded bg-white border border-neutral-200 p-2 text-xs">
                  {result.resetToken}
                </code>
                <Link
                  to={`/reset-password?token=${encodeURIComponent(result.resetToken)}`}
                  className="mt-2 inline-block text-xs font-medium text-neutral-950 underline"
                >
                  Continue to reset password
                </Link>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}
            <div>
              <label
                htmlFor="reset-email"
                className="block text-xs font-medium uppercase tracking-wider text-neutral-600 mb-1.5"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@business.com"
                  className="w-full rounded-xl border border-neutral-200 pl-10 pr-3.5 py-2.5 text-sm focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-neutral-950 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60 transition"
            >
              {isSubmitting ? 'Sending...' : 'Request Reset'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
