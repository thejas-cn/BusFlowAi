import React from 'react';
import { CloudRain, Flame, RotateCcw, Sun, X, Zap } from 'lucide-react';
import { useTransit } from '../context/TransitContext';
import { WeatherMode } from '../types/transit';

interface DemoPresetDrawerProps {
  open: boolean;
  onOpenChange: (next: boolean) => void;
}

export const DemoPresetDrawer: React.FC<DemoPresetDrawerProps> = ({ open, onOpenChange }) => {
  const { weather, setWeatherMode, applyDemoPreset } = useTransit();

  if (!open) return null;

  const weatherOptions: { mode: WeatherMode; label: string; icon: React.ReactNode }[] = [
    { mode: 'live', label: 'Live API', icon: <Zap className="h-3.5 w-3.5" /> },
    { mode: 'heavy_rain', label: 'Heavy Rain', icon: <CloudRain className="h-3.5 w-3.5" /> },
    { mode: 'extreme_heat', label: 'Heat >39°C', icon: <Flame className="h-3.5 w-3.5" /> },
    { mode: 'clear', label: 'Clear', icon: <Sun className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="fixed inset-0 z-[1040] flex items-center justify-center bg-black/80 p-4">
      <div className="obsidian-card w-full max-w-sm p-5 shadow-2xl">
        <div className="flex items-start justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Demo Scenarios & Weather
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              Trigger Bengaluru transit conditions instantly
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/5 text-slate-300 hover:text-white"
            aria-label="Close scenario modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#080B11]">
          <button
            type="button"
            onClick={() => {
              applyDemoPreset('kr_market_rain');
              onOpenChange(false);
            }}
            className="flex min-h-[48px] w-full items-center justify-between px-4 py-3 text-left text-xs font-medium text-red-200 transition-colors hover:bg-white/5"
          >
            <span>KR Market Rain Surge</span>
            <span className="font-mono text-[11px] text-red-400">74 pax · 12A Full</span>
          </button>

          <button
            type="button"
            onClick={() => {
              applyDemoPreset('silk_board_rush');
              onOpenChange(false);
            }}
            className="flex min-h-[48px] w-full items-center justify-between px-4 py-3 text-left text-xs font-medium text-amber-200 transition-colors hover:bg-white/5"
          >
            <span>Silk Board Peak Rush</span>
            <span className="font-mono text-[11px] text-amber-400">82 pax · 500D Full</span>
          </button>

          <button
            type="button"
            onClick={() => {
              applyDemoPreset('reset_default');
              onOpenChange(false);
            }}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/5"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>Reset Simulation</span>
          </button>
        </div>

        <div className="mt-4 border-t border-white/10 pt-3.5">
          <div className="mb-2.5 flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Bengaluru Weather Override</span>
            <span className="font-mono text-white">{weather.temperatureC.toFixed(1)}°C</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {weatherOptions.map((opt) => {
              const active = weather.mode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={() => setWeatherMode(opt.mode)}
                  className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'pill-segment-active border-transparent text-white'
                      : 'border-white/12 bg-[#080B11] text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {opt.icon}
                  <span className="whitespace-nowrap">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
