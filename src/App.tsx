import React, { useState } from 'react';
import { Bus, Cloud, CloudOff, Radio, Shield } from 'lucide-react';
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
  const { auth, cloudSyncEnabled } = useTransit();

  return (
    <div className="min-h-screen bg-[#071324] text-slate-100">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-[850] border-b border-white/10 bg-[#071324]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
          <button
            type="button"
            onClick={() => setPortal('passenger')}
            className="font-display text-base font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 sm:text-lg"
          >
            BusFlow<span className="text-[#00D2C6]">AI</span>
          </button>

          <nav
            aria-label="Primary application portals"
            className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#0E1E38] p-1"
          >
            <button
              type="button"
              onClick={() => setPortal('passenger')}
              className={`flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition shrink-0 sm:px-3 ${
                portal === 'passenger'
                  ? 'bg-[#00D2C6] text-[#071324]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Bus className="h-3.5 w-3.5" />
              <span>Passenger</span>
            </button>
            <button
              type="button"
              onClick={() => setPortal('conductor')}
              className={`flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition shrink-0 sm:px-3 ${
                portal === 'conductor'
                  ? 'bg-[#00D2C6] text-[#071324]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>Conductor</span>
            </button>
            <button
              type="button"
              onClick={() => setPortal('depot')}
              className={`flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition shrink-0 sm:px-3 ${
                portal === 'depot'
                  ? 'bg-[#00D2C6] text-[#071324]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              <span>{auth.isAuthenticated ? 'Control' : 'Depot'}</span>
            </button>
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              className={`flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition shrink-0 sm:px-3 ${
                cloudSyncEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-white/15 bg-[#0E1E38] text-slate-200 hover:border-[#00D2C6]/50 hover:text-white'
              }`}
              title="Open 2-Phone Field Test Helper & Cloud Sync Setup"
            >
              {cloudSyncEnabled ? (
                <Cloud className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <CloudOff className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span className="hidden sm:inline">
                {cloudSyncEnabled ? 'Live Sync' : '2-Phone Test'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main>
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

      <DemoPresetDrawer />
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
