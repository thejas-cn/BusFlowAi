import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bus,
  KeyRound,
  Lock,
  Minus,
  Navigation,
  Plus,
  Radio,
  ShieldCheck,
  Square,
  Users,
} from 'lucide-react';
import { useTransit } from '../context/TransitContext';
import { calculateAvailableCapacity, getCrowdLevel } from '../utils/transitMath';
import { BengaluruMap } from './BengaluruMap';

export const ConductorMode: React.FC = () => {
  const {
    stops,
    stopsById,
    routes,
    routesById,
    buses,
    trafficDelays,
    verifyConductorPin,
    updateBusOccupancy,
    updateBusLiveGps,
    cloudSyncEnabled,
    pushToast,
  } = useTransit();

  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const operableBuses = useMemo(
    () => buses.filter((b) => b.status === 'active' || b.status === 'dispatched'),
    [buses]
  );

  const [selectedBusId, setSelectedBusId] = useState<string>(
    operableBuses[0]?.id ?? 'BUS-12A-01'
  );
  const [broadcasting, setBroadcasting] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState<string>(
    'Idle · Tap Broadcast Live Bus GPS below'
  );
  const watchIdRef = useRef<number | null>(null);

  const selectedBus = buses.find((b) => b.id === selectedBusId) ?? operableBuses[0];

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyConductorPin(pinInput)) {
      setUnlocked(true);
      setPinError(null);
      pushToast('Conductor Mode Unlocked', 'Live ticket sync and GPS bus broadcast ready.', 'emerald');
    } else {
      setPinError('Invalid Conductor PIN. Default PIN is 1234.');
    }
  };

  const stopBroadcast = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setBroadcasting(false);
    if (selectedBus) {
      updateBusLiveGps(selectedBus.id, selectedBus.lat, selectedBus.lng, false);
    }
    setGpsStatusText('Stopped · Returned to route schedule simulation');
    pushToast('GPS Broadcast Stopped', 'Bus returned to scheduled corridor telemetry.', 'cyan');
  };

  const startBroadcast = () => {
    if (!selectedBus) return;
    if (!navigator.geolocation) {
      pushToast('Geolocation unsupported', 'This device browser does not expose GPS.', 'red');
      return;
    }

    setBroadcasting(true);
    setGpsStatusText('Acquiring live phone GPS lock...');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        updateBusLiveGps(selectedBus.id, latitude, longitude, true);
        setGpsStatusText(
          `Broadcasting · ${latitude.toFixed(5)}, ${longitude.toFixed(5)} (±${Math.round(
            accuracy
          )}m)`
        );
      },
      (err) => {
        setGpsStatusText(`GPS signal error (${err.message}). Try Send GPS Ping outdoors.`);
        setBroadcasting(false);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );

    pushToast(
      `Broadcasting Bus ${selectedBus.routeNumber}`,
      'Live phone GPS coordinates are updating on all maps.',
      'emerald'
    );
  };

  const sendSinglePing = () => {
    if (!selectedBus || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        updateBusLiveGps(selectedBus.id, latitude, longitude, true);
        setGpsStatusText(`GPS ping sent · ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        pushToast(
          `GPS ping sent for Route ${selectedBus.routeNumber}`,
          'Passengers & Depot map updated to your exact position.',
          'emerald'
        );
      },
      () => {
        pushToast('GPS ping blocked', 'Allow browser location permission to send live ping.', 'amber');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  if (!unlocked) {
    return (
      <div className="mx-auto w-full max-w-[440px] px-4 pb-12 pt-5">
        <div className="mb-5 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#60A5FA]">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Crew Live <span className="text-[#60A5FA]">Telemetry.</span>
          </h1>
          <p className="mt-1.5 text-xs text-[#9CA3AF]">
            Unlock with your BMTC Conductor Duty PIN to update seats and broadcast live bus GPS.
          </p>
        </div>

        <form onSubmit={handleUnlock} className="space-y-4">
          <div className="obsidian-card divide-y divide-white/10">
            <div className="p-4">
              <label
                htmlFor="conductor-pin"
                className="mb-1.5 block text-xs font-medium text-[#9CA3AF]"
              >
                Conductor Duty PIN
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#60A5FA]" />
                <input
                  id="conductor-pin"
                  type="password"
                  inputMode="numeric"
                  required
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    if (pinError) setPinError(null);
                  }}
                  placeholder="Enter 4-digit PIN (1234)"
                  className="min-h-[48px] w-full rounded-2xl border border-white/10 bg-[#080B11] pl-10 pr-4 font-mono text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between px-4 py-3 text-xs">
              <span className="text-[#9CA3AF]">
                Field Test PIN: <code className="font-mono text-white">1234</code>
              </span>
              <button
                type="button"
                onClick={() => setPinInput('1234')}
                className="min-h-[32px] rounded-full border border-blue-400/40 bg-blue-500/15 px-3 text-[11px] font-semibold text-[#93C5FD] hover:bg-blue-500/25"
              >
                Quick-Fill PIN
              </button>
            </div>
          </div>

          {pinError && (
            <p className="rounded-2xl border border-red-400/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
              {pinError}
            </p>
          )}

          <button
            type="submit"
            className="btn-electric-pill flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Unlock Conductor Console</span>
          </button>
        </form>
      </div>
    );
  }

  const availableSeats = selectedBus
    ? calculateAvailableCapacity(
        selectedBus.capacity,
        selectedBus.currentPassengers,
        selectedBus.expectedAlighting
      )
    : 0;
  const crowd = selectedBus ? getCrowdLevel(availableSeats, selectedBus.capacity) : 'Low';

  return (
    <div className="mx-auto w-full max-w-[440px] space-y-4 px-4 pb-12 pt-3 sm:pt-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#60A5FA]">
            Conductor Mode · {cloudSyncEnabled ? 'Firebase Live' : 'Local'}
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-bold tracking-tight text-white">
            Live Bus <span className="text-[#60A5FA]">Broadcast</span>
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            if (broadcasting) stopBroadcast();
            setUnlocked(false);
          }}
          className="min-h-[38px] shrink-0 rounded-full border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
        >
          Lock
        </button>
      </div>

      {/* Primary Broadcast GPS CTA */}
      {selectedBus && (
        <div className="space-y-2">
          {broadcasting ? (
            <button
              type="button"
              onClick={stopBroadcast}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border border-red-400/50 bg-red-500/90 px-6 text-sm font-semibold text-white transition-transform active:scale-[0.98]"
            >
              <Square className="h-4 w-4 fill-current" />
              <span>Stop Live Bus GPS</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startBroadcast}
              className="btn-electric-pill flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white"
            >
              <Radio className="h-4 w-4" />
              <span>Broadcast Live Bus GPS</span>
            </button>
          )}
          <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-[#9CA3AF]">
            <span className="truncate">{gpsStatusText}</span>
            <button
              type="button"
              onClick={sendSinglePing}
              className="shrink-0 font-semibold text-[#60A5FA] hover:underline"
            >
              One-tap Ping
            </button>
          </div>
        </div>
      )}

      {/* Unified Divided Card for Bus Selection + Occupancy Counters */}
      {selectedBus && (
        <div className="obsidian-card divide-y divide-white/10">
          {/* Bus Selector */}
          <div className="p-4">
            <label
              htmlFor="conductor-bus-select"
              className="mb-1.5 block text-xs font-medium text-[#9CA3AF]"
            >
              Assigned BMTC Bus
            </label>
            <select
              id="conductor-bus-select"
              value={selectedBus.id}
              onChange={(e) => {
                if (broadcasting) stopBroadcast();
                setSelectedBusId(e.target.value);
              }}
              className="min-h-[46px] w-full rounded-2xl border border-white/10 bg-[#080B11] px-3.5 text-sm font-medium text-white focus:border-blue-500 focus:outline-none"
            >
              {buses.map((b) => (
                <option key={b.id} value={b.id}>
                  Route {b.routeNumber} · {b.busCode} ({b.status})
                </option>
              ))}
            </select>
          </div>

          {/* Live Capacity Badge */}
          <div className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="text-xs font-medium text-[#9CA3AF]">Recalculated Capacity</p>
              <p className="mt-0.5 font-mono text-xs text-slate-300">
                {selectedBus.capacity} − {selectedBus.currentPassengers} +{' '}
                {selectedBus.expectedAlighting} = {availableSeats}
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 font-mono text-sm font-bold tabular-nums ${
                availableSeats === 0
                  ? 'bg-red-500/15 text-red-400'
                  : availableSeats <= 12
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-emerald-500/15 text-emerald-400'
              }`}
            >
              {availableSeats} free ({crowd})
            </span>
          </div>

          {/* Current Passengers Counter */}
          <div className="p-4">
            <div className="mb-2.5 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-white">
                <Users className="h-4 w-4 text-[#60A5FA]" />
                Current Onboard
              </span>
              <span className="font-mono text-sm font-bold tabular-nums text-white">
                {selectedBus.currentPassengers} / {selectedBus.capacity}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() =>
                  updateBusOccupancy(selectedBus.id, {
                    currentPassengers: selectedBus.currentPassengers - 5,
                  })
                }
                className="min-h-[44px] rounded-xl border border-white/12 bg-[#080B11] font-mono text-xs font-bold text-slate-200 hover:border-blue-400/50 active:scale-[0.97]"
              >
                -5
              </button>
              <button
                type="button"
                onClick={() =>
                  updateBusOccupancy(selectedBus.id, {
                    currentPassengers: selectedBus.currentPassengers - 1,
                  })
                }
                className="flex min-h-[44px] items-center justify-center rounded-xl border border-white/12 bg-[#080B11] text-slate-200 hover:border-blue-400/50 active:scale-[0.97]"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateBusOccupancy(selectedBus.id, {
                    currentPassengers: selectedBus.currentPassengers + 1,
                  })
                }
                className="flex min-h-[44px] items-center justify-center rounded-xl border border-white/12 bg-[#080B11] text-slate-200 hover:border-blue-400/50 active:scale-[0.97]"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateBusOccupancy(selectedBus.id, {
                    currentPassengers: selectedBus.currentPassengers + 5,
                  })
                }
                className="min-h-[44px] rounded-xl border border-white/12 bg-[#080B11] font-mono text-xs font-bold text-slate-200 hover:border-blue-400/50 active:scale-[0.97]"
              >
                +5
              </button>
              <button
                type="button"
                onClick={() =>
                  updateBusOccupancy(selectedBus.id, {
                    currentPassengers: selectedBus.capacity,
                    expectedAlighting: 0,
                  })
                }
                className="min-h-[44px] rounded-xl border border-red-400/40 bg-red-500/15 text-[11px] font-bold text-red-200 hover:bg-red-500/25 active:scale-[0.97]"
              >
                Full
              </button>
            </div>
          </div>

          {/* Expected Alighting Counter */}
          <div className="p-4">
            <div className="mb-2.5 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-white">
                <Bus className="h-4 w-4 text-emerald-400" />
                Expected Alighting Next Stop
              </span>
              <span className="font-mono text-sm font-bold tabular-nums text-emerald-400">
                +{selectedBus.expectedAlighting}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() =>
                  updateBusOccupancy(selectedBus.id, {
                    expectedAlighting: selectedBus.expectedAlighting - 5,
                  })
                }
                className="min-h-[44px] rounded-xl border border-white/12 bg-[#080B11] font-mono text-xs font-bold text-slate-200 hover:border-emerald-400/50 active:scale-[0.97]"
              >
                -5
              </button>
              <button
                type="button"
                onClick={() =>
                  updateBusOccupancy(selectedBus.id, {
                    expectedAlighting: selectedBus.expectedAlighting - 1,
                  })
                }
                className="flex min-h-[44px] items-center justify-center rounded-xl border border-white/12 bg-[#080B11] text-slate-200 hover:border-emerald-400/50 active:scale-[0.97]"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateBusOccupancy(selectedBus.id, {
                    expectedAlighting: selectedBus.expectedAlighting + 1,
                  })
                }
                className="flex min-h-[44px] items-center justify-center rounded-xl border border-white/12 bg-[#080B11] text-slate-200 hover:border-emerald-400/50 active:scale-[0.97]"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateBusOccupancy(selectedBus.id, {
                    expectedAlighting: selectedBus.expectedAlighting + 5,
                  })
                }
                className="min-h-[44px] rounded-xl border border-white/12 bg-[#080B11] font-mono text-xs font-bold text-slate-200 hover:border-emerald-400/50 active:scale-[0.97]"
              >
                +5
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Map Preview */}
      <div className="obsidian-card p-3.5">
        <div className="mb-2.5 flex items-center justify-between px-1 text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-white">
            <Navigation className="h-3.5 w-3.5 text-[#60A5FA]" />
            Bus {selectedBus?.routeNumber} Position
          </span>
          <span className="font-mono text-[11px] text-[#9CA3AF]">
            {selectedBus?.lat.toFixed(4)}, {selectedBus?.lng.toFixed(4)}
          </span>
        </div>
        <BengaluruMap
          mode="passenger"
          stops={stops}
          stopsById={stopsById}
          routes={routes}
          routesById={routesById}
          buses={buses}
          trafficDelays={trafficDelays}
          trackedBusId={selectedBus?.id}
          focusStopId={routesById[selectedBus?.routeId ?? '']?.stopIds[0]}
          heightClass="h-[340px]"
          resizeTrigger={unlocked ? 'unlocked' : 'locked'}
        />
      </div>
    </div>
  );
};
