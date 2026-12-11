import React, { useState } from 'react';
import { CloudRain, Flame, RotateCcw, SlidersHorizontal, Sun, X, Zap } from 'lucide-react';
import { useTransit } from '../context/TransitContext';
import { WeatherMode } from '../types/transit';

export const DemoPresetDrawer: React.FC = () => {
  const [open, setOpen] = useState(false);
  const { weather, setWeatherMode, applyDemoPreset } = useTransit();

  const weatherOptions: { mode: WeatherMode; label: string; icon: React.ReactNode }[] = [
    { mode: 'live', label: 'Live API', icon: <Zap className="h-3.5 w-3.5" /> },
    { mode: 'heavy_rain', label: 'Heavy Rain', icon: <CloudRain className="h-3.5 w-3.5" /> },
    { mode: 'extreme_heat', label: 'Heat >39°C', icon: <Flame className="h-3.5 w-3.5" /> },
    { mode: 'clear', label: 'Clear', icon: <Sun className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="fixed bottom-20 right-3 z-[900] lg:bottom-6 lg:right-6">
      {open ? (
        <div className="w-[300px] rounded-2xl border border-white/15 bg-[#0E1E38]/95 p-4 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Demo Preset Scenarios
              </h3>
              <p className="text-[11px] text-slate-400">
                Trigger Bengaluru transit scenarios instantly
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Close preset drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => {
                applyDemoPreset('kr_market_rain');
                setOpen(false);
              }}
              className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-left text-xs font-medium text-red-200 transition hover:bg-red-500/20"
            >
              <span>KR Market Rain Surge</span>
              <span className="font-mono text-[11px] text-red-300">72 pax · 12A Full</span>
            </button>

            <button
              type="button"
              onClick={() => {
                applyDemoPreset('silk_board_rush');
                setOpen(false);
              }}
              className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-left text-xs font-medium text-amber-200 transition hover:bg-amber-500/20"
            >
              <span>Silk Board Peak Rush</span>
              <span className="font-mono text-[11px] text-amber-300">64 pax · 500D Full</span>
            </button>

            <button
              type="button"
              onClick={() => {
                applyDemoPreset('reset_default');
                setOpen(false);
              }}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Simulation
            </button>
          </div>

          <div className="mt-4 border-t border-white/10 pt-3">
            <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
              <span>Demo Weather Override</span>
              <span className="font-mono text-slate-300">{weather.temperatureC.toFixed(1)}°C</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {weatherOptions.map((opt) => {
                const active = weather.mode === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => setWeatherMode(opt.mode)}
                    className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                      active
                        ? 'border-[#00D2C6] bg-[#00D2C6]/15 text-[#00D2C6]'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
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
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-[44px] items-center gap-2 rounded-full border border-[#00D2C6]/40 bg-[#0F203C]/95 px-4 py-2.5 text-xs font-semibold text-[#00D2C6] shadow-xl backdrop-blur-md transition hover:bg-[#162d52]"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span className="whitespace-nowrap">Demo Scenarios</span>
        </button>
      )}
    </div>
  );
};
