import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useTransit } from '../context/TransitContext';

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useTransit();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-3 top-16 z-[1100] flex w-[calc(100%-1.5rem)] max-w-sm flex-col gap-2 sm:right-5 sm:top-20"
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'emerald' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : toast.tone === 'amber' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          ) : toast.tone === 'red' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-[#60A5FA]" />
          );

        const borderTone =
          toast.tone === 'emerald'
            ? 'border-emerald-400/35'
            : toast.tone === 'amber'
            ? 'border-amber-400/35'
            : toast.tone === 'red'
            ? 'border-red-400/35'
            : 'border-blue-400/35';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-2xl border ${borderTone} bg-[#0E121B]/95 p-3.5 shadow-2xl transition-opacity duration-200`}
          >
            <div className="mt-0.5">{icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white">{toast.title}</p>
              <p className="mt-0.5 text-xs text-[#9CA3AF] leading-relaxed">{toast.description}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 hover:text-white"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
