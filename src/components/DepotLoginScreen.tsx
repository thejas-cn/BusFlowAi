import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CloudOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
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
    <div className="mx-auto w-full max-w-[460px] px-4 pb-14 pt-5 sm:pt-8">
      {/* Reference-style Centered Hero */}
      <div className="mb-5 text-center">
        <h1 className="font-display text-3xl font-bold tracking-tight text-white">
          More Control
        </h1>
        <p className="mt-1 text-sm text-[#9CA3AF]">
          to manage Bengaluru&apos;s{' '}
          <span className="font-semibold text-[#60A5FA]">fleet faster!</span>
        </p>
      </div>

      {/* Reference-style Divided Permission Preview Card */}
      <div className="obsidian-card mb-4 divide-y divide-white/10">
        <div className="flex items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-semibold text-white">Emergency Bus 24C Dispatch</p>
            <p className="mt-0.5 text-xs text-[#9CA3AF]">
              Human-in-the-loop relief approval for crowded corridors.
            </p>
          </div>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/25 text-[#9CA3AF]">
            <Lock className="h-3.5 w-3.5" />
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-semibold text-white">Fleet Occupancy & Conductor Sync</p>
            <p className="mt-0.5 text-xs text-[#9CA3AF]">
              Adjust live passenger counts, alighting, and custom BMTC routes.
            </p>
          </div>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/25 text-[#9CA3AF]">
            <Lock className="h-3.5 w-3.5" />
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-semibold text-white">Role-Gated Official Access</p>
            <p className="mt-0.5 text-xs text-[#9CA3AF]">
              Only authorized official Gmail accounts can enter Control Room.
            </p>
          </div>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[#05070A]">
            <Check className="h-4 w-4 stroke-[3]" />
          </span>
        </div>
      </div>

      {/* Google Sign-In Primary Glowing Pill CTA */}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={googleLoading}
        className="btn-electric-pill flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full px-5 text-sm font-semibold text-white disabled:opacity-60"
      >
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#DBEAFE"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#BFDBFE"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EFF6FF"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        <span>
          {googleLoading
            ? 'Verifying Google Account...'
            : 'Sign in with Official Google Account'}
        </span>
      </button>

      {!cloudSyncEnabled && (
        <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-amber-300">
          <CloudOff className="h-3.5 w-3.5" />
          <span>Firebase not active — use Officer Email + PIN fallback below.</span>
        </p>
      )}

      {/* Email + PIN Fallback Card */}
      <form onSubmit={handleSubmit} className="mt-5 space-y-3">
        <div className="obsidian-card divide-y divide-white/10">
          <div className="p-4">
            <label
              htmlFor="depot-officer-email"
              className="mb-1.5 block text-xs font-medium text-[#9CA3AF]"
            >
              Official Gmail ID Fallback
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#60A5FA]" />
              <input
                id="depot-officer-email"
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="bmtc.depot.official@gmail.com"
                className="min-h-[46px] w-full rounded-2xl border border-white/10 bg-[#080B11] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="p-4">
            <label
              htmlFor="depot-officer-pin"
              className="mb-1.5 block text-xs font-medium text-[#9CA3AF]"
            >
              Officer PIN
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#60A5FA]" />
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
                placeholder="Enter Officer PIN (2026)"
                className="min-h-[46px] w-full rounded-2xl border border-white/10 bg-[#080B11] pl-10 pr-4 font-mono text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[11px]">
            <div className="flex items-center gap-1.5 text-[#9CA3AF]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <code className="font-mono text-slate-200">{defaultOfficialId}</code>
              <span>·</span>
              <code className="font-mono text-slate-200">{auth.setupPin}</code>
            </div>
            <button
              type="button"
              onClick={() => {
                setEmail(defaultOfficialId);
                setOfficerPin(auth.setupPin);
                setError(null);
              }}
              className="min-h-[30px] rounded-full border border-blue-400/40 bg-blue-500/15 px-3 font-semibold text-[#93C5FD] hover:bg-blue-500/25"
            >
              Quick-Fill
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-red-400/40 bg-red-500/12 p-3.5 text-xs font-medium text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
        >
          <span>Verify & Enter Control Room</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </form>

      <div className="mt-4 text-center">
        <button
          type="button"
          onClick={() => setManageOpen(true)}
          className="min-h-[36px] text-xs font-medium text-[#60A5FA] hover:underline"
        >
          Manage Official Access IDs (Setup PIN)
        </button>
      </div>

      {/* Modal for Official Access IDs protected by Officer Setup PIN */}
      {manageOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/80 p-4">
          <div className="obsidian-card w-full max-w-lg p-5 shadow-2xl">
            <OfficialAccessPanel requirePin={true} onClose={() => setManageOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
};
