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
  const [gpsStatusText, setGpsStatusText] = useState<string>('Idle · Tap Start Live GPS to broadcast');
  const watchIdRef = useRef<number | null>(null);

  const selectedBus = buses.find((b) => b.id === selectedBusId) ?? operableBuses[0];

  // Clean up GPS watcher on unmount or stop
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
          `Broadcasting live · ${latitude.toFixed(5)}, ${longitude.toFixed(5)} (±${Math.round(
            accuracy
          )}m)`
        );
      },
      (err) => {
        setGpsStatusText(`GPS signal error (${err.message}). Try Send GPS Ping or outdoor sky.`);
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
        setGpsStatusText(`One-tap GPS ping sent · ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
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
      <div className="mx-auto flex w-full max-w-md flex-col justify-center px-4 pb-24 pt-10">
        <div className="rounded-2xl border border-white/12 bg-[#112240]/95 p-6 shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#00D2C6]/15 text-[#00D2C6]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#00D2C6]">BMTC Crew Operations</p>
              <h1 className="font-display text-xl font-bold text-white">
                Conductor & Live Bus GPS
              </h1>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-300 leading-relaxed">
            Enter your Conductor Duty PIN to update live onboard passenger counts and broadcast your
            phone GPS as a moving BMTC bus.
          </p>

          <form onSubmit={handleUnlock} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="conductor-pin"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Conductor Duty PIN
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
                  placeholder="Enter 4-digit Conductor PIN"
                  className="min-h-[50px] w-full rounded-xl border border-white/15 bg-[#0B192C] pl-10 pr-4 font-mono text-sm text-white placeholder:text-slate-500 focus:border-[#00D2C6] focus:outline-none"
                />
              </div>
            </div>

            {pinError && (
              <p className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-xs text-red-200">
                {pinError}
              </p>
            )}

            <button
              type="submit"
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#00D2C6] px-5 py-3 text-sm font-bold text-[#071324] transition hover:bg-[#19e3d7]"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Unlock Conductor Console</span>
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between rounded-xl border border-white/10 bg-[#0B192C]/80 px-3.5 py-2.5 text-xs">
            <span className="text-slate-400">
              Field Test PIN: <code className="font-mono text-slate-100">1234</code>
            </span>
            <button
              type="button"
              onClick={() => setPinInput('1234')}
              className="rounded-lg border border-[#00D2C6]/40 bg-[#00D2C6]/10 px-2.5 py-1 text-[11px] font-semibold text-[#00D2C6] hover:bg-[#00D2C6]/20"
            >
              Quick-Fill PIN
            </button>
          </div>
        </div>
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
    <div className="mx-auto w-full max-w-7xl px-4 pb-24 pt-4 sm:px-6 lg:pb-10 lg:pt-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#112240]/90 p-4">
        <div>
          <p className="text-xs font-semibold text-[#00D2C6]">
            Conductor Live Operations · {cloudSyncEnabled ? 'Firebase Cloud Sync' : 'Local Mode'}
          </p>
          <h1 className="font-display text-xl font-bold text-white">
            Live Ticket Occupancy & Bus GPS Broadcaster
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            if (broadcasting) stopBroadcast();
            setUnlocked(false);
          }}
          className="min-h-[40px] rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
        >
          Lock Console
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Controls */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-white/10 bg-[#112240]/90 p-5">
            <label
              htmlFor="conductor-bus-select"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Assigned BMTC Bus
            </label>
            <select
              id="conductor-bus-select"
              value={selectedBus?.id ?? ''}
              onChange={(e) => {
                if (broadcasting) stopBroadcast();
                setSelectedBusId(e.target.value);
              }}
              className="min-h-[48px] w-full rounded-xl border border-white/15 bg-[#0B192C] px-3.5 text-sm font-medium text-white focus:border-[#00D2C6] focus:outline-none"
            >
              {buses.map((b) => (
                <option key={b.id} value={b.id}>
                  Route {b.routeNumber} · {b.busCode} ({b.status})
                </option>
              ))}
            </select>

            {selectedBus && (
              <div className="mt-4 space-y-4">
                {/* Live Capacity Formula Summary */}
                <div className="rounded-xl border border-white/10 bg-[#0B192C] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-400">Available Capacity</span>
                    <span
                      className={`font-mono text-2xl font-bold tabular-nums ${
                        availableSeats === 0
                          ? 'text-red-400'
                          : availableSeats <= 12
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {availableSeats} seats ({crowd})
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-xs text-slate-300">
                    {selectedBus.capacity} − {selectedBus.currentPassengers} +{' '}
                    {selectedBus.expectedAlighting} = {availableSeats} free
                  </p>
                </div>

                {/* Current Passengers Controls */}
                <div className="rounded-xl border border-white/10 bg-[#0B192C] p-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                      <Users className="h-4 w-4 text-[#00D2C6]" />
                      Current Passengers Onboard
                    </span>
                    <span className="font-mono text-base font-bold tabular-nums text-white">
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
                      className="min-h-[44px] rounded-lg border border-white/12 bg-[#112240] font-mono text-xs font-bold text-slate-200 hover:border-[#00D2C6]"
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
                      className="flex min-h-[44px] items-center justify-center rounded-lg border border-white/12 bg-[#112240] text-slate-200 hover:border-[#00D2C6]"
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
                      className="flex min-h-[44px] items-center justify-center rounded-lg border border-white/12 bg-[#112240] text-slate-200 hover:border-[#00D2C6]"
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
                      className="min-h-[44px] rounded-lg border border-white/12 bg-[#112240] font-mono text-xs font-bold text-slate-200 hover:border-[#00D2C6]"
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
                      className="min-h-[44px] rounded-lg border border-red-500/40 bg-red-500/15 text-[11px] font-bold text-red-200 hover:bg-red-500/25"
                    >
                      Full
                    </button>
                  </div>
                </div>

                {/* Expected Alighting Controls */}
                <div className="rounded-xl border border-white/10 bg-[#0B192C] p-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                      <Bus className="h-4 w-4 text-emerald-400" />
                      Expected Alighting Next Stop
                    </span>
                    <span className="font-mono text-base font-bold tabular-nums text-emerald-300">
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
                      className="min-h-[44px] rounded-lg border border-white/12 bg-[#112240] font-mono text-xs font-bold text-slate-200 hover:border-emerald-400"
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
                      className="flex min-h-[44px] items-center justify-center rounded-lg border border-white/12 bg-[#112240] text-slate-200 hover:border-emerald-400"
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
                      className="flex min-h-[44px] items-center justify-center rounded-lg border border-white/12 bg-[#112240] text-slate-200 hover:border-emerald-400"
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
                      className="min-h-[44px] rounded-lg border border-white/12 bg-[#112240] font-mono text-xs font-bold text-slate-200 hover:border-emerald-400"
                    >
                      +5
                    </button>
                  </div>
                </div>

                {/* Live Phone GPS Broadcast Controls */}
                <div className="rounded-xl border border-[#00D2C6]/35 bg-[#00D2C6]/8 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-bold text-[#00D2C6]">
                      <Radio className="h-4 w-4" />
                      Phone GPS Bus Broadcaster
                    </span>
                    <span className="font-mono text-[11px] text-slate-300">
                      {broadcasting || selectedBus.liveGpsActive ? 'LIVE GPS' : 'SIMULATED'}
                    </span>
                  </div>

                  <p className="mt-1.5 text-[11px] text-slate-300">{gpsStatusText}</p>

                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    {broadcasting ? (
                      <button
                        type="button"
                        onClick={stopBroadcast}
                        className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-red-500 px-4 text-xs font-bold text-white hover:bg-red-400"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Stop GPS Broadcast</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={startBroadcast}
                        className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#00D2C6] px-4 text-xs font-bold text-[#071324] hover:bg-[#19e3d7]"
                      >
                        <Navigation className="h-4 w-4" />
                        <span>Start Live GPS Broadcast</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={sendSinglePing}
                      className="min-h-[46px] rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-semibold text-slate-200 hover:bg-white/10"
                    >
                      Send GPS Ping
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Map showing Conductor's Bus moving live */}
        <div className="rounded-2xl border border-white/10 bg-[#112240]/90 p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Live Bus Position Preview
              </h2>
              <p className="text-xs text-slate-400">
                Tracking Route {selectedBus?.routeNumber} ({selectedBus?.busCode})
              </p>
            </div>
            <span className="font-mono text-xs text-slate-300">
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
            heightClass="h-[440px]"
          />
        </div>
      </div>
    </div>
  );
};
