import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, MapPin, Search } from 'lucide-react';
import { BusStop } from '../types/transit';

interface StopComboboxProps {
  label: string;
  stops: BusStop[];
  value: string;
  onChange: (stopId: string) => void;
  excludeStopId?: string;
  rightAction?: React.ReactNode;
}

export const StopCombobox: React.FC<StopComboboxProps> = ({
  label,
  stops,
  value,
  onChange,
  excludeStopId,
  rightAction,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const nonDepotStops = useMemo(
    () => stops.filter((s) => !s.isDepot && s.id !== excludeStopId),
    [stops, excludeStopId]
  );

  const selectedStop = useMemo(
    () => stops.find((s) => s.id === value) ?? nonDepotStops[0],
    [stops, value, nonDepotStops]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return nonDepotStops;
    return nonDepotStops.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.area.toLowerCase().includes(q) ||
        s.zone.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q)
    );
  }, [nonDepotStops, query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={wrapperRef} className="relative">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-[#9CA3AF]">{label}</label>
        {rightAction}
      </div>

      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          setQuery('');
        }}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#080B11] px-3.5 py-2.5 text-left transition-colors hover:border-blue-400/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <MapPin className="h-4 w-4 shrink-0 text-[#60A5FA]" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">{selectedStop?.name}</p>
            <p className="truncate text-[11px] text-[#9CA3AF]">
              {selectedStop?.area} · {selectedStop?.zone} · {selectedStop?.waitingDemand ?? 0} waiting
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#9CA3AF] transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-[600] overflow-hidden rounded-2xl border border-white/12 bg-[#0E121B] shadow-2xl">
          <div className="flex items-center gap-2 border-b border-white/10 px-3.5 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search 56 Bengaluru stops, area, or zone..."
              className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
              autoFocus
            />
          </div>
          <div className="max-h-60 overflow-y-auto divide-y divide-white/[0.06] py-1">
            {filtered.length === 0 ? (
              <div className="px-4 py-3 text-xs text-[#9CA3AF]">No matching BMTC stops found.</div>
            ) : (
              filtered.map((stop) => {
                const active = stop.id === selectedStop?.id;
                return (
                  <button
                    key={stop.id}
                    type="button"
                    onClick={() => {
                      onChange(stop.id);
                      setOpen(false);
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition-colors ${
                      active ? 'bg-blue-500/15 text-[#60A5FA]' : 'text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{stop.name}</p>
                      <p className="truncate text-[11px] text-[#9CA3AF]">
                        {stop.area} · {stop.zone} · {stop.code}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                        {stop.waitingDemand} pax
                      </span>
                      {active && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#05070A]">
                          <Check className="h-3 w-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
