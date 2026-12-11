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
        className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#00D2C6] font-bold text-[#071324] shadow-sm transition hover:bg-[#19e3d7] shrink-0 ${
          compact ? 'min-h-[36px] px-2.5 py-1.5 text-xs sm:px-3' : 'min-h-[42px] px-4 py-2 text-xs'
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
          className="flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#00D2C6]/45 bg-[#00D2C6]/12 px-2.5 py-1.5 text-xs font-semibold text-[#00D2C6] transition hover:bg-[#00D2C6]/20 shrink-0 sm:px-3"
          title="Install BusFlowAI on iPhone or iPad"
        >
          <Share className="h-3.5 w-3.5" />
          <span className={compact ? 'hidden md:inline' : ''}>Install iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#112240] p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-base font-bold text-white">
                  Install BusFlowAI on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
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
                  Launch <strong className="text-[#00D2C6]">BusFlowAI</strong> as a standalone mobile app.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 min-h-[42px] w-full rounded-xl bg-[#00D2C6] text-xs font-bold text-[#071324] hover:bg-[#19e3d7]"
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
