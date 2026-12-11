import React, { useState } from 'react';
import { AlertCircle, ArrowRight, CloudOff, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useTransit } from '../context/TransitContext';
import { OfficialAccessPanel } from './OfficialAccessModal';

export const DepotLoginScreen: React.FC = () => {
  const { auth, loginDepotOfficer, loginDepotWithGoogle, cloudSyncEnabled } = useTransit();
  const [email, setEmail] = useState('');
  const [officerPin, setOfficerPin] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);

  const defaultOfficialId = auth.authorizedEmails[0] ?? 'bmtc.depot.official@gmail.com';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!officerPin.trim()) {
      setError('Enter your Officer PIN (default: 2026) or sign in via Google Auth.');
      return;
    }
    const res = loginDepotOfficer(email, officerPin);
    if (!res.ok) {
      setError(res.error ?? 'Access Denied — Unauthorized Email ID or Invalid PIN');
    } else {
      setError(null);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    const res = await loginDepotWithGoogle();
    setGoogleLoading(false);
    if (!res.ok) {
      setError(res.error ?? 'Google Sign-In failed.');
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col items-center justify-center px-4 pb-24 pt-8 sm:px-6 lg:py-14">
      <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Login Card */}
        <div className="rounded-2xl border border-white/12 bg-[#112240]/95 p-6 shadow-2xl backdrop-blur-md lg:col-span-7">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#00D2C6]/15 text-[#00D2C6]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#00D2C6]">Protected Operations Portal</p>
              <h1 className="font-display text-xl font-bold text-white sm:text-2xl">
                Official BMTC Depot Officer Login
              </h1>
            </div>
          </div>

          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            Access to real-time Bengaluru demand telemetry, conductor capacity overrides, and
            emergency bus dispatch approvals is restricted to verified official Gmail IDs.
          </p>

          {/* Firebase Google Sign-In Primary Option */}
          <div className="mt-5">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading}
              className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-white/20 bg-white px-4 py-2.5 text-sm font-bold text-[#071324] shadow-sm transition hover:bg-slate-100 disabled:opacity-60"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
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
              <span>
                {googleLoading ? 'Verifying Google Account...' : 'Sign in with Google (Firebase Auth)'}
              </span>
            </button>

            {!cloudSyncEnabled && (
              <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-amber-300/90">
                <CloudOff className="h-3.5 w-3.5" />
                <span>
                  Firebase not configured yet — use Officer PIN fallback below or add Firebase config.
                </span>
              </p>
            )}
          </div>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              or Officer Email + PIN Fallback
            </span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <label
                  htmlFor="depot-officer-email"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Authorized Official Gmail ID
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="depot-officer-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter authorized @gmail.com"
                    className="min-h-[50px] w-full rounded-xl border border-white/15 bg-[#0B192C] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-[#00D2C6] focus:outline-none"
                  />
                </div>
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="depot-officer-pin"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Officer PIN
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="depot-officer-pin"
                    type="password"
                    inputMode="numeric"
                    required
                    value={officerPin}
                    onChange={(e) => {
                      setOfficerPin(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="PIN (2026)"
                    className="min-h-[50px] w-full rounded-xl border border-white/15 bg-[#0B192C] pl-10 pr-4 font-mono text-sm text-white placeholder:text-slate-500 focus:border-[#00D2C6] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-500/45 bg-red-500/15 p-3.5 text-xs font-medium text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#00D2C6] px-5 py-3 text-sm font-bold text-[#071324] shadow-lg shadow-[#00D2C6]/20 transition hover:bg-[#19e3d7]"
            >
              <span>Verify & Enter Control Room</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Subtle Helper Indicator with Quick-Fill */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B192C]/80 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-300">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>Default ID:</span>
              <code className="font-mono text-slate-100">{defaultOfficialId}</code>
              <span className="text-slate-500">·</span>
              <span>PIN:</span>
              <code className="font-mono text-slate-100">{auth.setupPin}</code>
            </div>
            <button
              type="button"
              onClick={() => {
                setEmail(defaultOfficialId);
                setOfficerPin(auth.setupPin);
                setError(null);
              }}
              className="min-h-[32px] rounded-lg border border-[#00D2C6]/40 bg-[#00D2C6]/10 px-3 py-1 text-[11px] font-semibold text-[#00D2C6] transition hover:bg-[#00D2C6]/20"
            >
              Quick-Fill ID & PIN
            </button>
          </div>
        </div>

        {/* Admin Access Setup Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0E1E38]/90 p-6 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <KeyRound className="h-4 w-4" />
              <span>Official Access Administration</span>
            </div>
            <h2 className="mt-1.5 font-display text-lg font-bold text-white">
              Customize Official Gmail Access
            </h2>
            <p className="mt-2 text-xs text-slate-400 leading-relaxed">
              Depot administrators can add, replace, or revoke authorized official Gmail IDs using
              the Officer Setup PIN (default <span className="font-mono text-slate-200">2026</span>).
            </p>
          </div>

          <div className="mt-6 space-y-3">
            <div className="rounded-xl border border-white/10 bg-[#071324]/70 p-3.5 text-xs text-slate-300">
              <p className="font-medium text-white">Strict Role-Gated Enforcement</p>
              <p className="mt-1 text-slate-400">
                Any non-listed personal Gmail or unverified email receives an immediate{' '}
                <span className="text-red-300">Access Denied</span> block.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setManageOpen(true)}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white transition hover:border-[#00D2C6]/50 hover:bg-white/10"
            >
              <KeyRound className="h-4 w-4 text-[#00D2C6]" />
              <span>Manage Official Access IDs</span>
            </button>
          </div>
        </div>
      </div>

      {/* Modal for Official Access IDs protected by Officer Setup PIN */}
      {manageOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#112240] p-5 shadow-2xl">
            <OfficialAccessPanel requirePin={true} onClose={() => setManageOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
};
