import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`btn-electric-pill flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold text-white shrink-0 ${
          compact ? 'min-h-[36px] px-3 text-xs' : 'min-h-[42px] px-4 text-xs'
        }`}
        title="Install BusFlowAI app to your home screen"
      >
        <Download className="h-3.5 w-3.5" />
        <span className={compact ? 'hidden md:inline' : ''}>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border border-white/20 bg-white/5 px-3 text-xs font-semibold text-[#93C5FD] transition-colors hover:border-blue-400/50 shrink-0"
          title="Install BusFlowAI on iPhone or iPad"
        >
          <Share className="h-3.5 w-3.5" />
          <span className={compact ? 'hidden md:inline' : ''}>Install iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/80 p-4">
            <div className="obsidian-card w-full max-w-sm p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-base font-bold text-white">
                  Install BusFlowAI on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/5 text-slate-300 hover:text-white"
                  aria-label="Close iOS install instructions"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 list-inside list-decimal space-y-2 text-xs text-slate-300">
                <li>
                  Tap the <strong className="text-white">Share</strong> button in the Safari toolbar.
                </li>
                <li>
                  Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  Launch <strong className="text-[#60A5FA]">BusFlowAI</strong> as a standalone mobile app.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="btn-electric-pill mt-4 min-h-[44px] w-full rounded-full text-xs font-semibold text-white"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
