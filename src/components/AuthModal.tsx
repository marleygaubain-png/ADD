import { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onEnterDemoMode: () => void;
}

export function AuthModal({
  isOpen,
  onClose,
  onGoogleSignIn,
  onEnterDemoMode,
}: AuthModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      await onGoogleSignIn();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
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
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 sm:p-7 space-y-5">
          <div className="space-y-1.5">
            <h2 id="auth-modal-title" className="font-display font-bold text-2xl text-[#070B14]">
              Client Portal Sign In
            </h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Manage your business&apos;s booking engine, customer appointments, and active website
              plan &amp; maintenance subscription.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs leading-relaxed"
            >
              {error}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogle}
              className="w-full py-3.5 px-4 rounded-xl bg-[#070B14] hover:bg-[#0F172A] disabled:opacity-60 text-white font-bold text-sm transition-colors flex items-center justify-center gap-3 shadow-sm"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{loading ? 'Connecting Google Account...' : 'Continue with Google'}</span>
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#DCE4F0]" />
              <span className="px-3 text-xs text-[#64748B]">or explore live workspace</span>
              <div className="flex-grow border-t border-[#DCE4F0]" />
            </div>

            <button
              type="button"
              onClick={() => {
                onEnterDemoMode();
                onClose();
              }}
              className="w-full py-3 px-4 rounded-xl bg-[#F4F7FB] hover:bg-slate-100 border border-[#CBD5E1] text-[#070B14] font-semibold text-sm transition-colors"
            >
              Open Interactive Client Demo
            </button>
          </div>

          <div className="flex items-start gap-2.5 pt-3 border-t border-[#DCE4F0] text-xs text-[#475569]">
            <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
            <span>
              Google sign-in syncs your booking engine, customer jobs, and billing directly to your
              private business account.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
