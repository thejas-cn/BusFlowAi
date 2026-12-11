import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-24 left-3 z-[920] flex items-center gap-2 rounded-full border border-amber-400/40 bg-[#0E121B] px-3.5 py-2 text-xs font-semibold text-amber-200 shadow-xl lg:bottom-6 lg:left-6"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
      <span>Offline Mode — Cached BMTC data active</span>
    </div>
  );
};
