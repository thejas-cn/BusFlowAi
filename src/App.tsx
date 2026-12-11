import React, { useState } from 'react';
import { Bus, Cloud, CloudOff, Radio, Shield, SlidersHorizontal } from 'lucide-react';
import { TransitProvider, useTransit } from './context/TransitContext';
import { CloudSyncModal } from './components/CloudSyncModal';
import { ConductorMode } from './components/ConductorMode';
import { DemoPresetDrawer } from './components/DemoPresetDrawer';
import { DepotDashboard } from './components/DepotDashboard';
import { DepotLoginScreen } from './components/DepotLoginScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PassengerView } from './components/PassengerView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ToastStack } from './components/ToastStack';

type AppPortal = 'passenger' | 'conductor' | 'depot';

const BusFlowShell: React.FC = () => {
  const [portal, setPortal] = useState<AppPortal>('passenger');
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [presetOpen, setPresetOpen] = useState(false);
  const { auth, cloudSyncEnabled, weather } = useTransit();

  return (
    <div className="relative min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-[#05070A] text-slate-100">
      {/* Static Zero-Lag Electric-Blue Top Ambient Glow */}
      <div
        aria-hidden="true"
        className="obsidian-ambient-glow pointer-events-none fixed inset-x-0 top-0 z-0 h-[55vh]"
      />

      {/* Minimal Obsidian Top Header */}
      <header className="relative z-[850] mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6 sm:pt-4">
        <div className="flex items-center justify-between gap-2">
          {/* Brand Logo + Wordmark */}
          <button
            type="button"
            onClick={() => setPortal('passenger')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white">
              <Bus className="h-4 w-4 text-[#93C5FD]" />
            </span>
            <span className="font-display text-base font-bold tracking-tight text-white sm:text-lg">
              BusFlow<span className="text-[#60A5FA]">AI</span>
            </span>
          </button>

          {/* Compact Pulsing Cloud Live + Live Weather Pill */}
          <div className="hidden items-center gap-2 rounded-full border border-white/12 bg-[#0C1018]/90 px-3 py-1.5 text-[11px] font-medium text-slate-200 sm:flex">
            <span
              className={`h-2 w-2 rounded-full ${
                cloudSyncEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span>{cloudSyncEnabled ? 'Cloud Live' : 'Local Mode'}</span>
            <span className="text-white/20">·</span>
            <span className="font-mono tabular-nums text-[#93C5FD]">
              {weather.temperatureC.toFixed(0)}°C BLR
            </span>
          </div>

          {/* Minimal Circular Outlined Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />

            <button
              type="button"
              onClick={() => setPresetOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/5 text-slate-200 transition-colors hover:border-blue-400/50 hover:text-white"
              title="Demo Scenarios & Weather Override"
              aria-label="Open Demo Scenarios"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              className={`flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-colors sm:px-3 ${
                cloudSyncEnabled
                  ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-white/20 bg-white/5 text-slate-200 hover:border-blue-400/50'
              }`}
              title="2-Phone Field Test Helper & Firebase Sync"
              aria-label="Open Field Test & Cloud Sync"
            >
              {cloudSyncEnabled ? (
                <Cloud className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <CloudOff className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span className="hidden md:inline">
                {cloudSyncEnabled ? '2-Phone Sync' : 'Field Test'}
              </span>
            </button>
          </div>
        </div>

        {/* Centered Segmented Pill Navigation Switcher (Reference "Premium | Infinity" Style) */}
        <div className="mt-3.5 flex justify-center">
          <nav
            aria-label="Primary application portals"
            className="inline-flex w-full max-w-[360px] items-center gap-1 rounded-full border border-white/15 bg-[#0C1018]/90 p-1"
          >
            <button
              type="button"
              onClick={() => setPortal('passenger')}
              className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors ${
                portal === 'passenger'
                  ? 'pill-segment-active text-white'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <Bus className="h-3.5 w-3.5" />
              <span>Passenger</span>
            </button>
            <button
              type="button"
              onClick={() => setPortal('conductor')}
              className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors ${
                portal === 'conductor'
                  ? 'pill-segment-active text-white'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>Conductor</span>
            </button>
            <button
              type="button"
              onClick={() => setPortal('depot')}
              className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors ${
                portal === 'depot'
                  ? 'pill-segment-active text-white'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              <span>{auth.isAuthenticated ? 'Control' : 'Depot'}</span>
            </button>
          </nav>
        </div>
      </header>

      <main className="relative z-10">
        {portal === 'passenger' ? (
          <PassengerView />
        ) : portal === 'conductor' ? (
          <ConductorMode />
        ) : auth.isAuthenticated ? (
          <DepotDashboard />
        ) : (
          <DepotLoginScreen />
        )}
      </main>

      <DemoPresetDrawer open={presetOpen} onOpenChange={setPresetOpen} />
      <OfflineIndicator />
      <ToastStack />
      <CloudSyncModal open={syncModalOpen} onClose={() => setSyncModalOpen(false)} />
    </div>
  );
};

export default function App() {
  return (
    <TransitProvider>
      <BusFlowShell />
    </TransitProvider>
  );
}
