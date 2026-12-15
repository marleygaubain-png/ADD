import React, { useState } from 'react';
import { ArrowRight, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import type { ClientPortalSnapshot } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onClientLoginSuccess: (token: string, snapshot: ClientPortalSnapshot) => void;
  onGoToInquiry: () => void;
}

export function AuthModal({
  isOpen,
  onClose,
  onClientLoginSuccess,
  onGoToInquiry,
}: AuthModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter the Client Portal email and password you created on your contract link.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/client/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.token || !data?.snapshot) {
        setError(
          data.error ||
            'Invalid Client Portal credentials. Portal access is unlocked only after signing your contract and completing Autopay setup.'
        );
        return;
      }
      setPassword('');
      onClientLoginSuccess(data.token, data.snapshot as ClientPortalSnapshot);
      onClose();
    } catch {
      setError('Unable to reach the Client Portal right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      data-testid="client-login-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#070B14]/80 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-md bg-white rounded-2xl border border-[#DCE4F0] shadow-2xl overflow-hidden">
        {/* Dark midnight header band */}
        <div className="px-6 py-4 bg-[#070B14] text-white flex items-center justify-between gap-3 border-b border-[#1E293B]">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/src/assets/images/add_gaming_logo_1797324133389.jpg"
              alt="Aubain Design and Digital gaming emblem logo"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover ring-1 ring-[#38BDF8]/40 bg-[#070B14] shrink-0"
            />
            <span className="font-display font-extrabold text-base sm:text-lg tracking-tight leading-tight truncate">
              Aubain Design <span className="text-[#38BDF8]">and Digital</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 sm:p-7 space-y-5">
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>Approved Clients Only</span>
            </p>
            <h2 id="auth-modal-title" className="font-display font-bold text-2xl text-[#070B14]">
              Client Portal Sign In
            </h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Sign in with the email and password you created when signing your ADD contract and
              enabling Autopay.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              data-testid="client-login-error"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs leading-relaxed"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Client Portal Email
              </label>
              <input
                type="email"
                autoComplete="email"
                data-testid="client-login-email"
                placeholder="you@yourbusiness.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                autoComplete="current-password"
                data-testid="client-login-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              data-testid="client-login-submit"
              className="w-full py-3 px-4 rounded-xl bg-[#070B14] hover:bg-[#0F172A] disabled:opacity-60 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-[#38BDF8]" />
              <span>{loading ? 'Signing In...' : 'Sign In to Client Portal'}</span>
            </button>
          </form>

          {/* Invite-Only Gate Explanation */}
          <div
            data-testid="client-portal-invite-only-notice"
            className="p-4 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0] space-y-2.5"
          >
            <div className="flex items-start gap-2.5 text-xs text-[#475569]">
              <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong className="text-[#070B14]">Don&apos;t have a Client Portal login yet?</strong>{' '}
                New clients submit a project inquiry first. Once your questions are answered, ADD
                emails your private contract &amp; Autopay link to create your login and unlock live
                build status tracking.
              </p>
            </div>
            <button
              type="button"
              data-testid="auth-go-to-inquiry-btn"
              onClick={onGoToInquiry}
              className="w-full py-2.5 px-3.5 rounded-lg bg-white hover:bg-blue-50 border border-[#CBD5E1] hover:border-[#2563EB] text-[#2563EB] font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Submit a Project Inquiry First</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
