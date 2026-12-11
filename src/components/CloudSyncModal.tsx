import React, { useState } from 'react';
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  MapPin,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import { useTransit } from '../context/TransitContext';
import {
  clearFirebaseConfig,
  getSavedFirebaseConfig,
  isFirebaseConfigured,
  saveFirebaseConfig,
} from '../services/firebaseSync';
import { PWAInstallButton } from './PWAInstallButton';

interface CloudSyncModalProps {
  open: boolean;
  initialTab?: 'field_test' | 'cloud_setup';
  onClose: () => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  open,
  initialTab = 'field_test',
  onClose,
}) => {
  const {
    cloudSyncEnabled,
    lastCloudSyncAt,
    demandVotes,
    indoorDemoBypass,
    setIndoorDemoBypass,
    pushToast,
  } = useTransit();

  const [tab, setTab] = useState<'field_test' | 'cloud_setup'>(initialTab);
  const [copied, setCopied] = useState(false);

  const saved = getSavedFirebaseConfig();
  const [apiKey, setApiKey] = useState(saved.apiKey ?? '');
  const [authDomain, setAuthDomain] = useState(saved.authDomain ?? '');
  const [databaseURL, setDatabaseURL] = useState(saved.databaseURL ?? '');
  const [projectId, setProjectId] = useState(saved.projectId ?? '');
  const [storageBucket, setStorageBucket] = useState(saved.storageBucket ?? '');
  const [messagingSenderId, setMessagingSenderId] = useState(saved.messagingSenderId ?? '');
  const [appId, setAppId] = useState(saved.appId ?? '');
  const [jsonPaste, setJsonPaste] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);

  if (!open) return null;

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      pushToast('Test URL copied', 'Open this exact link on Phone 2 for live field testing.', 'emerald');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      pushToast('Copy manually', 'Select and copy the URL displayed in the box.', 'amber');
    }
  };

  const handleJsonApply = () => {
    try {
      const cleaned = jsonPaste.trim().replace(/^const\s+\w+\s*=\s*/, '').replace(/;$/, '');
      const parsed = JSON.parse(cleaned);
      setApiKey(parsed.apiKey ?? '');
      setAuthDomain(parsed.authDomain ?? '');
      setDatabaseURL(parsed.databaseURL ?? '');
      setProjectId(parsed.projectId ?? '');
      setStorageBucket(parsed.storageBucket ?? '');
      setMessagingSenderId(parsed.messagingSenderId ?? '');
      setAppId(parsed.appId ?? '');
      setParseError(null);
    } catch {
      setParseError('Paste valid JSON containing apiKey and databaseURL.');
    }
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    saveFirebaseConfig({
      apiKey: apiKey.trim(),
      authDomain: authDomain.trim(),
      databaseURL: databaseURL.trim(),
      projectId: projectId.trim(),
      storageBucket: storageBucket.trim(),
      messagingSenderId: messagingSenderId.trim(),
      appId: appId.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-[1050] flex items-center justify-center bg-black/80 p-4">
      <div className="obsidian-card max-h-[90dvh] w-full max-w-2xl overflow-y-auto p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              2-Phone Field Test & Cloud Sync
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Sync Passenger votes, Conductor GPS, and Depot Dispatches in real time
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/5 text-slate-300 hover:text-white"
            aria-label="Close helper modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented Sub-tabs */}
        <div className="mt-4 flex gap-1 rounded-full border border-white/15 bg-[#080B11] p-1">
          <button
            type="button"
            onClick={() => setTab('field_test')}
            className={`flex min-h-[38px] flex-1 items-center justify-center gap-2 rounded-full text-xs font-semibold transition-colors ${
              tab === 'field_test'
                ? 'pill-segment-active text-white'
                : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>2-Phone Helper</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('cloud_setup')}
            className={`flex min-h-[38px] flex-1 items-center justify-center gap-2 rounded-full text-xs font-semibold transition-colors ${
              tab === 'cloud_setup'
                ? 'pill-segment-active text-white'
                : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Cloud className="h-3.5 w-3.5" />
            <span>Firebase Config</span>
          </button>
        </div>

        {tab === 'field_test' ? (
          <div className="mt-4 space-y-4">
            {/* Sync Status Banner */}
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-xs ${
                cloudSyncEnabled
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                  : 'border-amber-400/35 bg-amber-500/10 text-amber-200'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {cloudSyncEnabled ? (
                  <Cloud className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <CloudOff className="h-4 w-4 shrink-0 text-amber-400" />
                )}
                <div>
                  <p className="font-semibold">
                    {cloudSyncEnabled
                      ? `Firebase Cloud Sync Active (${saved.projectId || 'busflowai'})`
                      : 'Running in Local Mode (Single Device)'}
                  </p>
                  <p className="text-[11px] opacity-80">
                    {cloudSyncEnabled
                      ? `Last cloud sync: ${lastCloudSyncAt ?? 'Connected'} · ${demandVotes.length} active 20m votes`
                      : 'Configure Firebase Realtime Database in the Firebase Config tab for 2-phone sync.'}
                  </p>
                </div>
              </div>

              {!cloudSyncEnabled && (
                <button
                  type="button"
                  onClick={() => setTab('cloud_setup')}
                  className="rounded-full bg-amber-400 px-3.5 py-1.5 text-[11px] font-bold text-[#05070A] hover:bg-amber-300"
                >
                  Configure Firebase
                </button>
              )}
            </div>

            {/* Copy Link for Phone 2 */}
            <div className="rounded-2xl border border-white/10 bg-[#080B11] p-4">
              <p className="text-xs font-semibold text-white">Open on Phone 2</p>
              <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                Share this URL to Phone 2 to test live Passenger → Conductor → Depot synchronization:
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="min-h-[42px] flex-1 rounded-full border border-white/12 bg-[#0E121B] px-3.5 font-mono text-xs text-slate-200"
                />
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="btn-electric-pill flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                <span className="text-[11px] text-[#9CA3AF]">
                  Install as standalone mobile app for outdoor field testing:
                </span>
                <PWAInstallButton />
              </div>
            </div>

            {/* 200m GPS Geofence Indoor Demo Bypass Toggle */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#080B11] p-4">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
                <div>
                  <p className="text-xs font-semibold text-white">
                    200m GPS Geofence Indoor Demo Bypass
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                    When OFF, demand votes require being within 200m of the bus stop. Turn ON for
                    indoor evaluation.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIndoorDemoBypass(!indoorDemoBypass)}
                className={`min-h-[38px] shrink-0 rounded-full px-4 text-xs font-bold transition-colors ${
                  indoorDemoBypass
                    ? 'bg-emerald-400 text-[#05070A]'
                    : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {indoorDemoBypass ? 'Bypass ON' : 'Enforcing 200m'}
              </button>
            </div>

            {/* Outdoor 2-Phone Test Script */}
            <div className="rounded-2xl border border-white/10 bg-[#080B11] p-4 text-xs">
              <p className="font-semibold text-[#60A5FA]">Quick 2-Phone Field Test Guide</p>
              <ol className="mt-2 list-inside list-decimal space-y-1.5 text-slate-300">
                <li>
                  <strong>Phone 1 (Passenger):</strong> Tap <em>Use GPS</em>, pick your stop,
                  and tap <em>Submit Demand</em> (auto-expires after 20 min).
                </li>
                <li>
                  <strong>Phone 2 (Conductor):</strong> Open <em>Conductor</em> tab (PIN:{' '}
                  <code className="font-mono text-white">1234</code>), select Route 12A, and tap{' '}
                  <em>Broadcast Live Bus GPS</em> or adjust ticket counts.
                </li>
                <li>
                  <strong>Phone 2 (Depot Officer):</strong> Open <em>Depot</em> tab (
                  <code className="font-mono text-white">bmtc.depot.official@gmail.com</code>, PIN:{' '}
                  <code className="font-mono text-white">2026</code> or Google Sign-In) and approve
                  Emergency Bus 24C.
                </li>
                <li>
                  <strong>Verify Live Sync:</strong> Watch Phone 1 display the live Bus 24C dispatch
                  alert and moving GPS pin automatically.
                </li>
              </ol>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#080B11] p-3.5 text-xs text-slate-300">
              Paste your Firebase Web App config JSON below (with Realtime Database enabled) and save
              to override the default <code className="font-mono text-[#60A5FA]">busflowai</code>{' '}
              cloud project.
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                Quick-Fill from Firebase Config JSON (optional)
              </label>
              <textarea
                value={jsonPaste}
                onChange={(e) => setJsonPaste(e.target.value)}
                rows={4}
                placeholder='{"apiKey": "...", "authDomain": "...", "databaseURL": "https://...-default-rtdb.firebaseio.com", "projectId": "...", ...}'
                className="w-full rounded-2xl border border-white/10 bg-[#080B11] p-3 font-mono text-xs text-slate-200 placeholder:text-slate-500 focus:border-[#60A5FA] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleJsonApply}
                className="min-h-[38px] rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08]"
              >
                Parse JSON into Fields
              </button>
              {parseError && <p className="text-xs text-red-400">{parseError}</p>}
            </div>

            <form onSubmit={handleSaveConfig} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">apiKey *</label>
                  <input
                    type="text"
                    required
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="min-h-[42px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3.5 font-mono text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">databaseURL *</label>
                  <input
                    type="text"
                    required
                    value={databaseURL}
                    onChange={(e) => setDatabaseURL(e.target.value)}
                    className="min-h-[42px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3.5 font-mono text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">authDomain</label>
                  <input
                    type="text"
                    value={authDomain}
                    onChange={(e) => setAuthDomain(e.target.value)}
                    className="min-h-[42px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3.5 font-mono text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">projectId</label>
                  <input
                    type="text"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="min-h-[42px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3.5 font-mono text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">storageBucket</label>
                  <input
                    type="text"
                    value={storageBucket}
                    onChange={(e) => setStorageBucket(e.target.value)}
                    className="min-h-[42px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3.5 font-mono text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">messagingSenderId</label>
                  <input
                    type="text"
                    value={messagingSenderId}
                    onChange={(e) => setMessagingSenderId(e.target.value)}
                    className="min-h-[42px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3.5 font-mono text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-slate-400">appId</label>
                <input
                  type="text"
                  value={appId}
                  onChange={(e) => setAppId(e.target.value)}
                  className="min-h-[42px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3.5 font-mono text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {isFirebaseConfigured() ? (
                  <button
                    type="button"
                    onClick={clearFirebaseConfig}
                    className="flex min-h-[42px] items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/10 px-4 text-xs font-semibold text-red-200 transition hover:bg-red-500/20"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Restore Default Live Config</span>
                  </button>
                ) : (
                  <div />
                )}

                <button
                  type="submit"
                  className="btn-electric-pill min-h-[44px] px-5 text-xs"
                >
                  Save Config & Reload Sync
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
