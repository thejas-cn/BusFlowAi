import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bus,
  Check,
  Clock,
  CloudRain,
  Database,
  Flame,
  LogOut,
  Minus,
  Plus,
  Radio,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useTransit } from '../context/TransitContext';
import { BusVehicle, DispatchStage } from '../types/transit';
import { calculateAvailableCapacity, getCrowdLevel } from '../utils/transitMath';
import { BengaluruMap } from './BengaluruMap';
import { DepotDataManager } from './DepotDataManager';
import { OfficialAccessPanel } from './OfficialAccessModal';

type DepotTab = 'control' | 'data' | 'settings';

export const DepotDashboard: React.FC = () => {
  const {
    stops,
    stopsById,
    routes,
    routesById,
    buses,
    trafficDelays,
    weather,
    dispatchRequests,
    updateBusOccupancy,
    approveEmergencyDispatch,
    createManualDispatchRequest,
    auth,
    logoutDepotOfficer,
  } = useTransit();

  const [activeTab, setActiveTab] = useState<DepotTab>('control');
  const [nowClock, setNowClock] = useState<string>(() =>
    new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  );

  const highestDemandStop = useMemo(() => {
    const nonDepot = stops.filter((s) => !s.isDepot);
    return [...nonDepot].sort((a, b) => b.waitingDemand - a.waitingDemand)[0] ?? nonDepot[0];
  }, [stops]);

  const [selectedStopId, setSelectedStopId] = useState<string>(
    highestDemandStop?.id ?? 'STP001'
  );
  const [fleetSearch, setFleetSearch] = useState('');
  const [conductorModalBusId, setConductorModalBusId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowClock(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const inspectedStop = stopsById[selectedStopId] ?? highestDemandStop;

  const stopBuses = useMemo(() => {
    if (!inspectedStop) return [];
    return buses
      .filter((b) => {
        const r = routesById[b.routeId];
        return (
          (b.status === 'active' || b.status === 'dispatched') &&
          r?.stopIds.includes(inspectedStop.id)
        );
      })
      .map((b) => ({
        bus: b,
        available: calculateAvailableCapacity(b.capacity, b.currentPassengers, b.expectedAlighting),
      }))
      .sort((a, b) => a.bus.etaMinutes - b.bus.etaMinutes);
  }, [buses, routesById, inspectedStop]);

  const upcomingForStop = stopBuses[0];
  const replacementForStop =
    stopBuses.find((item) => item.bus.id !== upcomingForStop?.bus.id && item.available >= 12) ??
    stopBuses[1];

  const primaryDispatchRequest =
    dispatchRequests.find((r) => r.stopId === inspectedStop?.id) ?? dispatchRequests[0];

  const filteredBuses = useMemo(() => {
    const q = fleetSearch.trim().toLowerCase();
    if (!q) return buses;
    return buses.filter(
      (b) =>
        b.routeNumber.toLowerCase().includes(q) ||
        b.busCode.toLowerCase().includes(q) ||
        (routesById[b.routeId]?.name ?? '').toLowerCase().includes(q)
    );
  }, [buses, fleetSearch, routesById]);

  const modalBus: BusVehicle | undefined = conductorModalBusId
    ? buses.find((b) => b.id === conductorModalBusId)
    : undefined;

  const stages: { key: DispatchStage; label: string }[] = [
    { key: 'request_created', label: 'Request created' },
    { key: 'officer_review', label: 'Officer review' },
    { key: 'bus_dispatched', label: 'Bus dispatched' },
    { key: 'passengers_notified', label: 'Notified' },
  ];

  const getStageIndex = (stage: DispatchStage) => stages.findIndex((s) => s.key === stage);

  const demandBarRatio = inspectedStop
    ? Math.min(1, inspectedStop.waitingDemand / Math.max(1, inspectedStop.demandThreshold * 2))
    : 0;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-3 sm:px-6 sm:pt-5">
      {/* Control Room Top Hazard / Weather Bar */}
      <div className="obsidian-card mb-5 flex flex-col justify-between gap-3 p-4 lg:flex-row lg:items-center">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#60A5FA]">
            BMTC Fleet Operations
          </p>
          <h1 className="font-display text-lg font-bold tracking-tight text-white sm:text-xl">
            Bengaluru Control <span className="text-[#60A5FA]">Dashboard</span>
          </h1>
          <p className="mt-0.5 text-xs text-[#9CA3AF]">
            Officer: <span className="font-mono text-slate-200">{auth.officerEmail}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Climate Hazard Badge */}
          <div
            className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
              weather.hazardActive
                ? 'border-amber-400/45 bg-amber-400/12 text-amber-200'
                : 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {weather.hazardActive ? (
              weather.mode === 'extreme_heat' || weather.temperatureC >= 39 ? (
                <Flame className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              ) : (
                <CloudRain className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              )
            ) : (
              <Sun className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            )}
            <span>
              {weather.hazardActive
                ? weather.hazardType ?? 'Weather hazard active'
                : `${weather.conditionLabel} · ${weather.temperatureC.toFixed(1)}°C`}
            </span>
          </div>

          {/* Live Clock */}
          <div className="flex items-center gap-1.5 rounded-full border border-white/12 bg-[#080B11] px-3.5 py-1.5 font-mono text-xs font-semibold tabular-nums text-slate-200">
            <Clock className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>{nowClock} IST</span>
          </div>

          {/* Logout */}
          <button
            type="button"
            onClick={logoutDepotOfficer}
            className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-slate-200 transition-colors hover:border-red-400/45 hover:bg-red-500/10 hover:text-red-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Segmented Pill Sub-navigation */}
      <div className="mb-5 flex w-full max-w-md items-center gap-1 rounded-full border border-white/15 bg-[#0C1018]/90 p-1">
        <button
          type="button"
          onClick={() => setActiveTab('control')}
          className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors ${
            activeTab === 'control'
              ? 'pill-segment-active text-white'
              : 'text-[#9CA3AF] hover:text-white'
          }`}
        >
          <Radio className="h-3.5 w-3.5" />
          <span>Control Room</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('data')}
          className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors ${
            activeTab === 'data'
              ? 'pill-segment-active text-white'
              : 'text-[#9CA3AF] hover:text-white'
          }`}
        >
          <Database className="h-3.5 w-3.5" />
          <span>Data Manager</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors ${
            activeTab === 'settings'
              ? 'pill-segment-active text-white'
              : 'text-[#9CA3AF] hover:text-white'
          }`}
        >
          <Settings className="h-3.5 w-3.5" />
          <span>Access</span>
        </button>
      </div>

      {activeTab === 'data' && <DepotDataManager />}

      {activeTab === 'settings' && (
        <div className="obsidian-card mx-auto max-w-2xl p-6">
          <OfficialAccessPanel requirePin={false} />
        </div>
      )}

      {activeTab === 'control' && (
        <div className="space-y-6">
          {/* Top Balanced 2-Column Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Interactive Bengaluru Route Map */}
            <div className="obsidian-card p-4 lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    City-Wide Live Route & Demand Map
                  </h2>
                  <p className="text-xs text-[#9CA3AF]">
                    Tap any stop to inspect queue pressure and active BMTC buses
                  </p>
                </div>
                <select
                  value={selectedStopId}
                  onChange={(e) => setSelectedStopId(e.target.value)}
                  className="min-h-[38px] max-w-full rounded-full border border-white/15 bg-[#080B11] px-3.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
                  aria-label="Inspect BMTC Stop"
                >
                  {stops
                    .filter((s) => !s.isDepot)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.waitingDemand} waiting)
                      </option>
                    ))}
                </select>
              </div>

              <BengaluruMap
                mode="depot"
                stops={stops}
                stopsById={stopsById}
                routes={routes}
                routesById={routesById}
                buses={buses}
                trafficDelays={trafficDelays}
                selectedStopId={selectedStopId}
                onSelectStop={(id) => setSelectedStopId(id)}
                activeDispatch={primaryDispatchRequest}
                heightClass="h-[340px] sm:h-[420px]"
                resizeTrigger={activeTab}
              />
            </div>

            {/* Right Column: Stop Demand + Emergency Dispatch Approval */}
            <div className="space-y-5 lg:col-span-5">
              {/* Stop Demand Panel */}
              {inspectedStop && (
                <div className="obsidian-card divide-y divide-white/10">
                  <div className="flex items-start justify-between gap-3 p-5">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#60A5FA]">
                        Stop Demand Telemetry
                      </p>
                      <h2 className="mt-0.5 font-display text-xl font-bold text-white">
                        {inspectedStop.name}
                      </h2>
                      <p className="text-xs text-[#9CA3AF]">
                        {inspectedStop.area} · {inspectedStop.code}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-2xl font-bold tabular-nums text-white">
                        {inspectedStop.waitingDemand}
                      </p>
                      <p className="text-[11px] text-[#9CA3AF]">Waiting pax</p>
                    </div>
                  </div>

                  {/* GPU scaleX Demand Threshold Bar */}
                  <div className="p-5">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="text-[#9CA3AF]">
                        Threshold ({inspectedStop.demandThreshold} pax)
                      </span>
                      <span
                        className={`font-semibold ${
                          inspectedStop.waitingDemand >= inspectedStop.demandThreshold
                            ? 'text-red-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {inspectedStop.waitingDemand >= inspectedStop.demandThreshold
                          ? 'Surge exceeded'
                          : 'Normal flow'}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${
                          inspectedStop.waitingDemand >= inspectedStop.demandThreshold
                            ? 'bg-red-400'
                            : 'bg-emerald-400'
                        }`}
                        style={{ transform: `scaleX(${Math.max(0.04, demandBarRatio)})` }}
                      />
                    </div>
                    <p className="mt-2 text-[11px] text-[#9CA3AF]">
                      Queue votes estimate waiting crowd · Voting ≠ a seat
                    </p>
                  </div>

                  {/* Upcoming vs Replacement Comparison */}
                  <div className="grid grid-cols-2 divide-x divide-white/10 text-xs">
                    <div className="p-4">
                      <p className="text-[11px] text-[#9CA3AF]">Upcoming Bus</p>
                      {upcomingForStop ? (
                        <>
                          <p className="mt-1 font-display text-sm font-bold text-white">
                            Route {upcomingForStop.bus.routeNumber}
                          </p>
                          <p
                            className={`mt-0.5 font-mono text-xs font-semibold ${
                              upcomingForStop.available === 0 ? 'text-red-400' : 'text-amber-300'
                            }`}
                          >
                            {upcomingForStop.available === 0
                              ? 'Full (0 seats)'
                              : `${upcomingForStop.available} free`}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-[#9CA3AF]">No bus nearby</p>
                      )}
                    </div>
                    <div className="p-4">
                      <p className="text-[11px] text-[#9CA3AF]">Replacement</p>
                      {replacementForStop ? (
                        <>
                          <p className="mt-1 font-display text-sm font-bold text-white">
                            Bus {replacementForStop.bus.routeNumber}
                          </p>
                          <p className="mt-0.5 font-mono text-xs font-semibold text-emerald-400">
                            {replacementForStop.available} seats ·{' '}
                            {replacementForStop.bus.etaMinutes}m
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 font-medium text-amber-300">Standby Bus 24C</p>
                      )}
                    </div>
                  </div>

                  {!dispatchRequests.some((r) => r.stopId === inspectedStop.id) && (
                    <div className="p-4">
                      <button
                        type="button"
                        onClick={() => createManualDispatchRequest(inspectedStop.id)}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-4 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-400/20"
                      >
                        <ShieldAlert className="h-4 w-4" />
                        <span>Queue Emergency Dispatch for {inspectedStop.name}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Emergency Dispatch Request Card */}
              {primaryDispatchRequest ? (
                <div className="obsidian-card divide-y divide-white/10 border-amber-400/35">
                  <div className="flex items-start justify-between gap-3 p-5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-amber-300">
                        <AlertTriangle className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-bold text-white">
                          Emergency Dispatch
                        </h3>
                        <p className="text-xs text-[#9CA3AF]">
                          {primaryDispatchRequest.stopName} · Human approval
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-red-500/15 px-2.5 py-1 text-[11px] font-bold text-red-300">
                      {primaryDispatchRequest.priority}
                    </span>
                  </div>

                  <div className="space-y-2 p-4 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#9CA3AF]">Hazard trigger</span>
                      <span className="text-right font-medium text-amber-200">
                        {primaryDispatchRequest.hazardType}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#9CA3AF]">Recommended</span>
                      <span className="text-right font-semibold text-[#60A5FA]">
                        {primaryDispatchRequest.recommendedAction}
                      </span>
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {stages.map((st, idx) => {
                        const currentIdx = getStageIndex(primaryDispatchRequest.stage);
                        const done = idx <= currentIdx;
                        return (
                          <div
                            key={st.key}
                            className={`rounded-full border px-2 py-1.5 text-center text-[11px] font-medium ${
                              done
                                ? 'border-blue-400/45 bg-blue-500/15 text-[#93C5FD]'
                                : 'border-white/10 bg-[#080B11] text-[#9CA3AF]'
                            }`}
                          >
                            {st.label}
                          </div>
                        );
                      })}
                    </div>

                    {primaryDispatchRequest.stage === 'bus_dispatched' ||
                    primaryDispatchRequest.stage === 'passengers_notified' ? (
                      <div className="flex items-center justify-between gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-4 py-3 text-xs font-semibold text-emerald-200">
                        <span className="flex items-center gap-2">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#05070A]">
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                          Bus 24C dispatched & notified
                        </span>
                        <span className="font-mono text-[11px] text-emerald-300">
                          {primaryDispatchRequest.approvedAt ?? 'Active'}
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => approveEmergencyDispatch(primaryDispatchRequest.id)}
                        className="btn-electric-pill flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold text-white"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        <span>Approve Emergency Dispatch</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="obsidian-card p-5 text-xs text-[#9CA3AF]">
                  No active emergency dispatch alerts. Select a crowded stop or trigger a demo
                  scenario to inspect dispatch approvals.
                </div>
              )}
            </div>
          </div>

          {/* Fleet Occupancy Section (Responsive Stacked Cards on Mobile + Table on Desktop) */}
          <div className="obsidian-card p-5">
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Fleet Occupancy & Conductor Simulator
                </h2>
                <p className="mt-0.5 text-xs text-[#9CA3AF]">
                  Formula:{' '}
                  <span className="font-mono text-slate-200">
                    Available = Capacity − Current + Alighting
                  </span>
                </p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  type="text"
                  value={fleetSearch}
                  onChange={(e) => setFleetSearch(e.target.value)}
                  placeholder="Filter route or bus code..."
                  className="min-h-[42px] w-full rounded-full border border-white/12 bg-[#080B11] pl-10 pr-4 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Mobile Stacked Cards (zero horizontal overflow) */}
            <div className="divide-y divide-white/10 md:hidden">
              {filteredBuses.map((bus) => {
                const available = calculateAvailableCapacity(
                  bus.capacity,
                  bus.currentPassengers,
                  bus.expectedAlighting
                );
                const crowd = getCrowdLevel(available, bus.capacity);
                return (
                  <div key={bus.id} className="space-y-3 py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-display text-sm font-bold text-white">
                          Route {bus.routeNumber}{' '}
                          <span className="font-mono text-xs font-normal text-[#9CA3AF]">
                            · {bus.busCode}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#9CA3AF]">
                          {bus.status === 'standby'
                            ? 'Standby at Depot'
                            : bus.status === 'dispatched'
                            ? 'Emergency Dispatched'
                            : `${crowd} · ${available} seats free`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConductorModalBusId(bus.id)}
                        className="min-h-[38px] rounded-full border border-white/15 bg-white/5 px-3 text-[11px] font-semibold text-[#93C5FD]"
                      >
                        Adjust
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#9CA3AF]">
                        Onboard: <strong className="font-mono text-white">{bus.currentPassengers}/{bus.capacity}</strong>
                      </span>
                      <span className="text-[#9CA3AF]">
                        Alighting: <strong className="font-mono text-emerald-400">+{bus.expectedAlighting}</strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Fleet Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] font-semibold text-[#9CA3AF]">
                    <th className="py-3 pr-3">Bus</th>
                    <th className="py-3 pr-3">Route</th>
                    <th className="py-3 pr-3 text-right">Cap</th>
                    <th className="py-3 pr-3 text-center">Current</th>
                    <th className="py-3 pr-3 text-center">Alighting</th>
                    <th className="py-3 pr-3 text-right">Available</th>
                    <th className="py-3 pr-3">Status</th>
                    <th className="py-3 text-right">Conductor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.08]">
                  {filteredBuses.map((bus) => {
                    const available = calculateAvailableCapacity(
                      bus.capacity,
                      bus.currentPassengers,
                      bus.expectedAlighting
                    );
                    const crowd = getCrowdLevel(available, bus.capacity);
                    const route = routesById[bus.routeId];

                    return (
                      <tr key={bus.id} className="transition-colors hover:bg-white/[0.03]">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2">
                            <Bus className="h-4 w-4 shrink-0 text-[#60A5FA]" />
                            <span className="font-mono font-semibold text-white">
                              {bus.busCode}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-slate-100">Route {bus.routeNumber}</p>
                          <p className="max-w-[200px] truncate text-[11px] text-[#9CA3AF]">
                            {route?.name}
                          </p>
                        </td>
                        <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-200">
                          {bus.capacity}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateBusOccupancy(bus.id, {
                                  currentPassengers: bus.currentPassengers - 1,
                                })
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/12 bg-[#080B11] text-slate-300 hover:border-blue-400"
                              aria-label={`Decrease current passengers for ${bus.routeNumber}`}
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-8 text-center font-mono font-bold tabular-nums text-white">
                              {bus.currentPassengers}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateBusOccupancy(bus.id, {
                                  currentPassengers: bus.currentPassengers + 1,
                                })
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/12 bg-[#080B11] text-slate-300 hover:border-blue-400"
                              aria-label={`Increase current passengers for ${bus.routeNumber}`}
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateBusOccupancy(bus.id, {
                                  expectedAlighting: bus.expectedAlighting - 1,
                                })
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/12 bg-[#080B11] text-slate-300 hover:border-emerald-400"
                              aria-label={`Decrease expected alighting for ${bus.routeNumber}`}
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-8 text-center font-mono font-bold tabular-nums text-emerald-400">
                              +{bus.expectedAlighting}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateBusOccupancy(bus.id, {
                                  expectedAlighting: bus.expectedAlighting + 1,
                                })
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/12 bg-[#080B11] text-slate-300 hover:border-emerald-400"
                              aria-label={`Increase expected alighting for ${bus.routeNumber}`}
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-right">
                          <span
                            className={`font-mono text-sm font-bold tabular-nums ${
                              available === 0
                                ? 'text-red-400'
                                : available <= 12
                                ? 'text-amber-300'
                                : 'text-emerald-400'
                            }`}
                          >
                            {available}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          {bus.status === 'standby' ? (
                            <span className="font-semibold text-amber-300">Standby</span>
                          ) : bus.status === 'dispatched' ? (
                            <span className="font-semibold text-[#60A5FA]">Dispatched</span>
                          ) : (
                            <span
                              className={`font-semibold ${
                                crowd === 'Full'
                                  ? 'text-red-400'
                                  : crowd === 'Limited'
                                  ? 'text-amber-300'
                                  : 'text-emerald-400'
                              }`}
                            >
                              {crowd}
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setConductorModalBusId(bus.id)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-[11px] font-semibold text-slate-200 hover:border-blue-400 hover:text-[#60A5FA]"
                          >
                            <Sliders className="h-3 w-3" />
                            <span>Update</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Conductor Occupancy Update Modal */}
      {modalBus && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/80 p-4">
          <div className="obsidian-card w-full max-w-md p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#60A5FA]">Conductor Ticket Sync</p>
                <h3 className="font-display text-lg font-bold text-white">
                  Route {modalBus.routeNumber} · {modalBus.busCode}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConductorModalBusId(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/5 text-slate-300 hover:text-white"
                aria-label="Close conductor modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-[#9CA3AF]">Current Passengers Onboard</span>
                  <span className="font-mono font-bold text-white">
                    {modalBus.currentPassengers} / {modalBus.capacity}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={modalBus.capacity}
                  value={modalBus.currentPassengers}
                  onChange={(e) =>
                    updateBusOccupancy(modalBus.id, {
                      currentPassengers: Number(e.target.value),
                    })
                  }
                  className="w-full accent-blue-500"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-[#9CA3AF]">Expected Passengers Getting Down</span>
                  <span className="font-mono font-bold text-emerald-400">
                    +{modalBus.expectedAlighting}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={modalBus.currentPassengers}
                  value={modalBus.expectedAlighting}
                  onChange={(e) =>
                    updateBusOccupancy(modalBus.id, {
                      expectedAlighting: Number(e.target.value),
                    })
                  }
                  className="w-full accent-emerald-400"
                />
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#080B11] p-3.5 text-xs">
                <p className="text-[#9CA3AF]">Live Capacity Prediction</p>
                <p className="mt-1 font-mono text-base font-bold text-[#60A5FA]">
                  {modalBus.capacity} − {modalBus.currentPassengers} + {modalBus.expectedAlighting}{' '}
                  ={' '}
                  {calculateAvailableCapacity(
                    modalBus.capacity,
                    modalBus.currentPassengers,
                    modalBus.expectedAlighting
                  )}{' '}
                  seats free
                </p>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    updateBusOccupancy(modalBus.id, {
                      currentPassengers: modalBus.capacity,
                      expectedAlighting: 0,
                    })
                  }
                  className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/15 px-3 text-xs font-semibold text-red-200 hover:bg-red-500/25"
                >
                  <Users className="h-3.5 w-3.5" />
                  Mark Full
                </button>
                <button
                  type="button"
                  onClick={() => setConductorModalBusId(null)}
                  className="btn-electric-pill min-h-[46px] flex-1 rounded-full px-4 text-xs font-semibold text-white"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
