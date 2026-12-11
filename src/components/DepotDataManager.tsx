import React, { useState } from 'react';
import { Bus, CheckCircle2, FileJson, Plus, Upload } from 'lucide-react';
import { useTransit } from '../context/TransitContext';

const SAMPLE_JSON = JSON.stringify(
  {
    stops: [
      {
        id: 'STP057',
        name: 'Hoskote Toll Gate',
        area: 'Hoskote',
        lat: 13.0707,
        lng: 77.7981,
        waiting_demand: 24,
        demand_level: 'Limited',
        zone: 'East',
      },
    ],
    active_buses: [
      {
        bus_code: 'KA-57-F-3812',
        route_id: '335E',
        capacity: 50,
        current_passengers: 28,
        expected_alighting: 6,
        lat: 12.961,
        lng: 77.635,
      },
    ],
  },
  null,
  2
);

const SAMPLE_CSV = `type,name_or_code,route_or_area,lat_or_capacity,lng_or_current,demand_or_alighting
stop,Hoskote Toll Gate,Hoskote,13.0707,77.7981,24
bus,KA-57-F-3812,335E,50,28,6`;

export const DepotDataManager: React.FC = () => {
  const { stops, addCustomBus, importCustomDataset } = useTransit();
  const nonDepotStops = stops.filter((s) => !s.isDepot);

  const [busCode, setBusCode] = useState('KA-57-F-8842');
  const [routeNumber, setRouteNumber] = useState('335E');
  const [routeName, setRouteName] = useState('Majestic — Whitefield Express');
  const [originStopId, setOriginStopId] = useState(
    nonDepotStops.find((s) => s.id === 'STP004')?.id ?? nonDepotStops[0]?.id ?? 'STP004'
  );
  const [destinationStopId, setDestinationStopId] = useState(
    nonDepotStops.find((s) => s.id === 'STP030')?.id ?? nonDepotStops[1]?.id ?? 'STP030'
  );
  const [capacity, setCapacity] = useState(50);
  const [currentPassengers, setCurrentPassengers] = useState(22);
  const [expectedAlighting, setExpectedAlighting] = useState(4);

  const [format, setFormat] = useState<'json' | 'csv'>('json');
  const [rawDataset, setRawDataset] = useState(SAMPLE_JSON);
  const [importStatus, setImportStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleAddBus = (e: React.FormEvent) => {
    e.preventDefault();
    if (!busCode.trim() || !routeNumber.trim()) return;
    addCustomBus({
      busCode,
      routeNumber,
      routeName,
      originStopId,
      destinationStopId,
      capacity: Number(capacity) || 50,
      currentPassengers: Number(currentPassengers) || 0,
      expectedAlighting: Number(expectedAlighting) || 0,
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setRawDataset(content);
      if (file.name.toLowerCase().endsWith('.csv')) setFormat('csv');
      else setFormat('json');
    };
    reader.readAsText(file);
  };

  const handleImport = () => {
    const res = importCustomDataset(rawDataset, format);
    setImportStatus({ ok: res.ok, msg: res.message });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Form: Add New BMTC Bus / Route */}
      <form
        onSubmit={handleAddBus}
        className="obsidian-card space-y-4 p-5 lg:col-span-5"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-blue-400/30 bg-blue-500/15 text-[#60A5FA]">
            <Bus className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Add BMTC Bus & Route
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              Deploy a new vehicle into live city telemetry
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs text-[#9CA3AF]">Bus Fleet Code</label>
            <input
              type="text"
              required
              value={busCode}
              onChange={(e) => setBusCode(e.target.value)}
              className="min-h-[44px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9CA3AF]">Route Number</label>
            <input
              type="text"
              required
              value={routeNumber}
              onChange={(e) => setRouteNumber(e.target.value)}
              className="min-h-[44px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs text-[#9CA3AF]">Corridor Name</label>
          <input
            type="text"
            value={routeName}
            onChange={(e) => setRouteName(e.target.value)}
            className="min-h-[44px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs text-[#9CA3AF]">Origin Stop</label>
            <select
              value={originStopId}
              onChange={(e) => setOriginStopId(e.target.value)}
              className="min-h-[44px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              {nonDepotStops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9CA3AF]">Destination Stop</label>
            <select
              value={destinationStopId}
              onChange={(e) => setDestinationStopId(e.target.value)}
              className="min-h-[44px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              {nonDepotStops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs text-[#9CA3AF]">Capacity</label>
            <input
              type="number"
              min={10}
              max={100}
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9CA3AF]">Current Pax</label>
            <input
              type="number"
              min={0}
              max={100}
              value={currentPassengers}
              onChange={(e) => setCurrentPassengers(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9CA3AF]">Alighting</label>
            <input
              type="number"
              min={0}
              max={100}
              value={expectedAlighting}
              onChange={(e) => setExpectedAlighting(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          className="btn-electric-pill flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold text-white"
        >
          <Plus className="h-4 w-4" />
          <span>Add Bus to Live Fleet</span>
        </button>
      </form>

      {/* Bulk JSON / CSV Dataset Importer */}
      <div className="obsidian-card space-y-4 p-5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-400/30 bg-amber-400/15 text-amber-300">
              <FileJson className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Feed Custom BMTC Dataset (JSON / CSV)
              </h3>
              <p className="text-xs text-[#9CA3AF]">
                Paste or upload stops and vehicles into the live network
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-full border border-white/15 bg-[#080B11] p-1">
            <button
              type="button"
              onClick={() => {
                setFormat('json');
                setRawDataset(SAMPLE_JSON);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                format === 'json'
                  ? 'pill-segment-active text-white'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setFormat('csv');
                setRawDataset(SAMPLE_CSV);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                format === 'csv'
                  ? 'pill-segment-active text-white'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              CSV
            </button>
          </div>
        </div>

        <textarea
          value={rawDataset}
          onChange={(e) => setRawDataset(e.target.value)}
          rows={10}
          className="w-full rounded-2xl border border-white/10 bg-[#05070A] p-3.5 font-mono text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
        />

        {importStatus && (
          <div
            className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${
              importStatus.ok
                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                : 'border-red-400/35 bg-red-500/10 text-red-300'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{importStatus.msg}</span>
          </div>
        )}

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 text-xs font-semibold text-slate-200 hover:bg-white/10">
            <Upload className="h-4 w-4" />
            <span>Upload .json or .csv</span>
            <input
              type="file"
              accept=".json,.csv,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={handleImport}
            className="btn-electric-pill min-h-[46px] rounded-full px-6 text-xs font-semibold text-white"
          >
            Load Dataset into Live App
          </button>
        </div>
      </div>
    </div>
  );
};
