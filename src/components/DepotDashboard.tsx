import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bus,
  CheckCircle2,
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

  // Highest-demand stop selected by default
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

  // Find upcoming and alternative buses for inspected stop
  const stopBuses = useMemo(() => {
    if (!inspectedStop) return [];
    return buses
      .filter((b) => {
        const r = routesById[b.routeId];
        return (b.status === 'active' || b.status === 'dispatched') && r?.stopIds.includes(inspectedStop.id);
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
    { key: 'passengers_notified', label: 'Passengers notified' },
  ];

  const getStageIndex = (stage: DispatchStage) => stages.findIndex((s) => s.key === stage);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-24 pt-4 sm:px-6 lg:pb-12 lg:pt-6">
      {/* Control Room Top Status Bar */}
      <div className="mb-5 flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#112240]/90 p-4 shadow-xl lg:flex-row lg:items-center">
        <div>
          <h1 className="font-display text-lg font-bold text-white sm:text-xl">
            BusFlowAI Control Dashboard · Bengaluru
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Signed in as <span className="font-mono text-slate-200">{auth.officerEmail}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Climate Hazard Badge */}
          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
              weather.hazardActive
                ? 'border-amber-500/45 bg-amber-500/15 text-amber-200'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {weather.hazardActive ? (
              weather.mode === 'extreme_heat' || weather.temperatureC >= 39 ? (
                <Flame className="h-4 w-4 shrink-0 text-amber-400" />
              ) : (
                <CloudRain className="h-4 w-4 shrink-0 text-amber-400" />
              )
            ) : (
              <Sun className="h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <span>
              {weather.hazardActive
                ? weather.hazardType ?? 'Weather hazard active'
                : `${weather.conditionLabel} · ${weather.temperatureC.toFixed(1)}°C`}
            </span>
          </div>

          {/* Live Clock */}
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0B192C] px-3 py-2 font-mono text-xs font-semibold tabular-nums text-slate-200">
            <Clock className="h-3.5 w-3.5 text-[#00D2C6]" />
            <span>{nowClock} IST</span>
          </div>

          {/* Logout */}
          <button
            type="button"
            onClick={logoutDepotOfficer}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="mb-5 flex items-center gap-2 overflow-x-auto rounded-xl border border-white/10 bg-[#112240]/75 p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('control')}
          className={`flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition ${
            activeTab === 'control'
              ? 'bg-[#00D2C6] text-[#071324]'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Radio className="h-4 w-4" />
          <span>Control Room</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('data')}
          className={`flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition ${
            activeTab === 'data'
              ? 'bg-[#00D2C6] text-[#071324]'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Database className="h-4 w-4" />
          <span>BMTC Data Manager</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition ${
            activeTab === 'settings'
              ? 'bg-[#00D2C6] text-[#071324]'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Settings className="h-4 w-4" />
          <span>Access Settings</span>
        </button>
      </div>

      {activeTab === 'data' && <DepotDataManager />}

      {activeTab === 'settings' && (
        <div className="mx-auto max-w-2xl rounded-2xl border border-white/10 bg-[#112240]/90 p-6">
          <OfficialAccessPanel requirePin={false} />
        </div>
      )}

      {activeTab === 'control' && (
        <div className="space-y-6">
          {/* Top Grid: Live Route Map + Demand & Emergency Dispatch Panels */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Live Bengaluru Route Map */}
            <div className="rounded-2xl border border-white/10 bg-[#112240]/90 p-4 lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    City-Wide Live Route & Demand Map
                  </h2>
                  <p className="text-xs text-slate-400">
                    Click any BMTC stop to inspect queue pressure and bus availability
                  </p>
                </div>
                <select
                  value={selectedStopId}
                  onChange={(e) => setSelectedStopId(e.target.value)}
                  className="min-h-[36px] rounded-lg border border-white/15 bg-[#0B192C] px-3 text-xs text-slate-200 focus:border-[#00D2C6] focus:outline-none"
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
                heightClass="h-[460px]"
              />
            </div>

            {/* Right Column: Stop Demand Panel + Human-in-the-Loop Emergency Dispatch Card */}
            <div className="space-y-5 lg:col-span-5">
              {/* Demand Panel */}
              {inspectedStop && (
                <div className="rounded-2xl border border-white/10 bg-[#112240]/90 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#00D2C6]">Stop Demand Telemetry</p>
                      <h2 className="mt-0.5 font-display text-xl font-bold text-white">
                        {inspectedStop.name}
                      </h2>
                      <p className="text-xs text-slate-400">
                        {inspectedStop.area} · {inspectedStop.code}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-2xl font-bold tabular-nums text-white">
                        {inspectedStop.waitingDemand}
                      </p>
                      <p className="text-[11px] text-slate-400">Waiting passengers</p>
                    </div>
                  </div>

                  {/* Demand Vote Bar */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="text-slate-300">
                        Demand vs alert threshold ({inspectedStop.demandThreshold} pax)
                      </span>
                      <span
                        className={`font-semibold ${
                          inspectedStop.waitingDemand >= inspectedStop.demandThreshold
                            ? 'text-red-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {inspectedStop.waitingDemand >= inspectedStop.demandThreshold
                          ? 'Surge threshold exceeded'
                          : 'Normal flow'}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          inspectedStop.waitingDemand >= inspectedStop.demandThreshold
                            ? 'bg-red-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (inspectedStop.waitingDemand /
                                Math.max(1, inspectedStop.demandThreshold * 2)) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      Demand votes track waiting queue only · Voting ≠ a seat
                    </p>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3.5 text-xs">
                    <div className="rounded-xl border border-white/10 bg-[#0B192C] p-3">
                      <p className="text-[11px] text-slate-400">Upcoming Bus</p>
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
                              : `${upcomingForStop.available} seats free`}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-slate-400">No active bus near stop</p>
                      )}
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#0B192C] p-3">
                      <p className="text-[11px] text-slate-400">Nearby Replacement</p>
                      {replacementForStop ? (
                        <>
                          <p className="mt-1 font-display text-sm font-bold text-white">
                            Bus {replacementForStop.bus.routeNumber}
                          </p>
                          <p className="mt-0.5 font-mono text-xs font-semibold text-emerald-400">
                            {replacementForStop.available} seats · {replacementForStop.bus.etaMinutes}{' '}
                            min
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-amber-300">Standby Bus 24C ready</p>
                      )}
                    </div>
                  </div>

                  {!dispatchRequests.some((r) => r.stopId === inspectedStop.id) && (
                    <button
                      type="button"
                      onClick={() => createManualDispatchRequest(inspectedStop.id)}
                      className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20"
                    >
                      <ShieldAlert className="h-4 w-4" />
                      <span>Create Emergency Dispatch Request for {inspectedStop.name}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Emergency Dispatch Request Card (Human-in-the-Loop) */}
              {primaryDispatchRequest ? (
                <div className="rounded-2xl border border-amber-500/40 bg-[#112240]/95 p-5 shadow-xl">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                        <AlertTriangle className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-bold text-white">
                          Emergency Dispatch Request
                        </h3>
                        <p className="text-xs text-slate-400">
                          Human-in-the-Loop Approval · {primaryDispatchRequest.stopName}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-md bg-red-500/20 px-2 py-1 text-[11px] font-bold text-red-300">
                      Priority: {primaryDispatchRequest.priority}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2 rounded-xl border border-white/10 bg-[#0B192C] p-3.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Hazard trigger</span>
                      <span className="text-right font-medium text-amber-200">
                        {primaryDispatchRequest.hazardType}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Recommended action</span>
                      <span className="text-right font-semibold text-[#00D2C6]">
                        {primaryDispatchRequest.recommendedAction}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Approval role</span>
                      <span className="font-medium text-slate-200">
                        {primaryDispatchRequest.approvalRole}
                      </span>
                    </div>
                  </div>

                  {/* 4-Stage Interactive Workflow Tracker */}
                  <div className="mt-4">
                    <p className="mb-2 text-[11px] font-medium text-slate-400">
                      Dispatch Workflow Progress
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {stages.map((st, idx) => {
                        const currentIdx = getStageIndex(primaryDispatchRequest.stage);
                        const done = idx <= currentIdx;
                        return (
                          <div
                            key={st.key}
                            className={`rounded-lg border p-2 text-center text-[11px] font-medium transition ${
                              done
                                ? 'border-[#00D2C6]/50 bg-[#00D2C6]/15 text-[#00D2C6]'
                                : 'border-white/10 bg-[#0B192C] text-slate-500'
                            }`}
                          >
                            {st.label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {primaryDispatchRequest.stage === 'bus_dispatched' ||
                  primaryDispatchRequest.stage === 'passengers_notified' ? (
                    <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-200">
                      <span className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        Bus 24C dispatched & passengers notified
                      </span>
                      <span className="font-mono text-[11px] text-emerald-300">
                        {primaryDispatchRequest.approvedAt ?? 'Active'}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => approveEmergencyDispatch(primaryDispatchRequest.id)}
                      className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#00D2C6] px-4 py-3 text-xs font-bold text-[#071324] shadow-lg shadow-[#00D2C6]/20 transition hover:bg-[#19e3d7]"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Approve Emergency Dispatch</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-white/10 bg-[#112240]/80 p-5 text-xs text-slate-300">
                  No active emergency dispatch alerts. Select any crowded stop or trigger a demo
                  scenario to review dispatch approvals.
                </div>
              )}
            </div>
          </div>

          {/* Fleet Occupancy Table & Conductor Simulator */}
          <div className="rounded-2xl border border-white/10 bg-[#112240]/90 p-5">
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Fleet Occupancy & Conductor Capacity Simulator
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Formula:{' '}
                  <span className="font-mono text-slate-200">
                    Available = Capacity − Current Passengers + Expected Alighting
                  </span>
                </p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={fleetSearch}
                  onChange={(e) => setFleetSearch(e.target.value)}
                  placeholder="Filter by route or bus code..."
                  className="min-h-[42px] w-full rounded-xl border border-white/12 bg-[#0B192C] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-[#00D2C6] focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] font-semibold text-slate-400">
                    <th className="py-3 pr-3">Bus</th>
                    <th className="py-3 pr-3">Route</th>
                    <th className="py-3 pr-3 text-right">Capacity</th>
                    <th className="py-3 pr-3 text-center">Current Passengers</th>
                    <th className="py-3 pr-3 text-center">Expected Alighting</th>
                    <th className="py-3 pr-3 text-right">Available Capacity</th>
                    <th className="py-3 pr-3">Status</th>
                    <th className="py-3 text-right">Conductor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {filteredBuses.map((bus) => {
                    const available = calculateAvailableCapacity(
                      bus.capacity,
                      bus.currentPassengers,
                      bus.expectedAlighting
                    );
                    const crowd = getCrowdLevel(available, bus.capacity);
                    const route = routesById[bus.routeId];

                    return (
                      <tr key={bus.id} className="transition hover:bg-white/[0.03]">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2">
                            <Bus className="h-4 w-4 shrink-0 text-[#00D2C6]" />
                            <span className="font-mono font-semibold text-white">
                              {bus.busCode}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-slate-100">Route {bus.routeNumber}</p>
                          <p className="max-w-[200px] truncate text-[11px] text-slate-400">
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
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-[#0B192C] text-slate-300 hover:border-[#00D2C6] hover:text-white"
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
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-[#0B192C] text-slate-300 hover:border-[#00D2C6] hover:text-white"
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
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-[#0B192C] text-slate-300 hover:border-[#00D2C6] hover:text-white"
                              aria-label={`Decrease expected alighting for ${bus.routeNumber}`}
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-8 text-center font-mono font-bold tabular-nums text-emerald-300">
                              +{bus.expectedAlighting}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateBusOccupancy(bus.id, {
                                  expectedAlighting: bus.expectedAlighting + 1,
                                })
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-[#0B192C] text-slate-300 hover:border-[#00D2C6] hover:text-white"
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
                            <span className="font-semibold text-amber-300">Standby at Depot</span>
                          ) : bus.status === 'dispatched' ? (
                            <span className="font-semibold text-[#00D2C6]">Emergency Dispatched</span>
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
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/12 bg-[#0B192C] px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-[#00D2C6] hover:text-[#00D2C6]"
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
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#112240] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#00D2C6]">Conductor Ticket Sync</p>
                <h3 className="font-display text-lg font-bold text-white">
                  Route {modalBus.routeNumber} · {modalBus.busCode}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConductorModalBusId(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Close conductor modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-300">Current Passengers Onboard</span>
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
                  className="w-full accent-[#00D2C6]"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-300">Expected Passengers Getting Down</span>
                  <span className="font-mono font-bold text-emerald-300">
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

              <div className="rounded-xl border border-white/10 bg-[#0B192C] p-3.5 text-xs">
                <p className="text-slate-400">Live Capacity Prediction</p>
                <p className="mt-1 font-mono text-base font-bold text-[#00D2C6]">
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

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateBusOccupancy(modalBus.id, {
                      currentPassengers: modalBus.capacity,
                      expectedAlighting: 0,
                    })
                  }
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/15 px-3 text-xs font-semibold text-red-200 hover:bg-red-500/25"
                >
                  <Users className="h-3.5 w-3.5" />
                  Mark Full (50/50)
                </button>
                <button
                  type="button"
                  onClick={() => setConductorModalBusId(null)}
                  className="min-h-[44px] flex-1 rounded-xl bg-[#00D2C6] px-4 text-xs font-bold text-[#071324]"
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
