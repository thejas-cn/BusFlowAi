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
            <Info className="h-4 w-4 shrink-0 text-[#00D2C6]" />
          );

        const borderTone =
          toast.tone === 'emerald'
            ? 'border-emerald-500/35'
            : toast.tone === 'amber'
            ? 'border-amber-500/35'
            : toast.tone === 'red'
            ? 'border-red-500/35'
            : 'border-[#00D2C6]/35';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border ${borderTone} bg-[#0F203C]/95 p-3.5 shadow-xl backdrop-blur-md transition-all`}
          >
            <div className="mt-0.5">{icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-100">{toast.title}</p>
              <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">{toast.description}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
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
