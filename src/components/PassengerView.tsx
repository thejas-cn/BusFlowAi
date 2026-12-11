import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bus,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudRain,
  Flame,
  LocateFixed,
  Lock,
  Minus,
  Navigation,
  Plus,
  Route as RouteIcon,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useTransit } from '../context/TransitContext';
import { evaluateBusesForJourney, getOccupancyPercent } from '../utils/transitMath';
import { detectNearestStop, haversineKm } from '../services/liveServices';
import { BengaluruMap } from './BengaluruMap';
import { StopCombobox } from './StopCombobox';

type PassengerStep = 1 | 2 | 3 | 4;
const GEOFENCE_RADIUS_KM = 0.2; // 200 meters

export const PassengerView: React.FC = () => {
  const {
    stops,
    stopsById,
    routes,
    routesById,
    buses,
    trafficDelays,
    weather,
    passengerQuery,
    submitPassengerDemand,
    userGpsLocation,
    setUserGpsLocation,
    activeDispatchForStop,
    activeVotesForStop,
    indoorDemoBypass,
    setIndoorDemoBypass,
    pushToast,
  } = useTransit();

  const [step, setStep] = useState<PassengerStep>(1);
  const [currentStopId, setCurrentStopId] = useState<string>(passengerQuery.currentStopId);
  const [destinationStopId, setDestinationStopId] = useState<string>(
    passengerQuery.destinationStopId
  );
  const [groupSize, setGroupSize] = useState<number>(passengerQuery.waitingGroupSize);
  const [preferredRoute, setPreferredRoute] = useState<string>(passengerQuery.preferredRoute);
  const [locatingGps, setLocatingGps] = useState(false);
  const [geofenceAlert, setGeofenceAlert] = useState<string | null>(null);
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [trackedBusId, setTrackedBusId] = useState<string | null>(null);

  const currentStop = stopsById[currentStopId] ?? stops[0];
  const destinationStop = stopsById[destinationStopId] ?? stops[1];

  const distanceToStopKm = useMemo(() => {
    if (!userGpsLocation || !currentStop) return null;
    return haversineKm(userGpsLocation.lat, userGpsLocation.lng, currentStop.lat, currentStop.lng);
  }, [userGpsLocation, currentStop]);

  const isWithinGeofence =
    indoorDemoBypass || (distanceToStopKm !== null && distanceToStopKm <= GEOFENCE_RADIUS_KM);

  const liveVotesAtStop = activeVotesForStop(currentStopId);

  const evaluation = useMemo(
    () =>
      evaluateBusesForJourney(
        buses,
        routes,
        stopsById,
        currentStopId,
        destinationStopId,
        preferredRoute
      ),
    [buses, routes, stopsById, currentStopId, destinationStopId, preferredRoute]
  );

  const primary = evaluation.primaryBus;
  const alternative = evaluation.alternativeBus;

  const activeTrackedBus = useMemo(() => {
    if (trackedBusId) {
      const found = buses.find((b) => b.id === trackedBusId);
      if (found) return found;
    }
    return alternative?.bus ?? primary?.bus ?? buses[0];
  }, [trackedBusId, buses, alternative, primary]);

  const emergencyDispatch = activeDispatchForStop(currentStopId);
  const emergencyDispatched =
    emergencyDispatch &&
    (emergencyDispatch.stage === 'bus_dispatched' ||
      emergencyDispatch.stage === 'passengers_notified');

  const dispatchedBus = useMemo(
    () => buses.find((b) => b.id === emergencyDispatch?.standbyBusId && b.status === 'dispatched'),
    [buses, emergencyDispatch]
  );

  const relevantTrafficDelay = useMemo(() => {
    const activeRoute = activeTrackedBus ? routesById[activeTrackedBus.routeId] : null;
    if (!activeRoute) return trafficDelays[0];
    return (
      trafficDelays.find(
        (d) =>
          activeRoute.stopIds.includes(d.fromStopId) ||
          activeRoute.stopIds.includes(d.toStopId) ||
          d.routeCode.includes(activeRoute.routeNumber)
      ) ?? trafficDelays[0]
    );
  }, [activeTrackedBus, routesById, trafficDelays]);

  const handleUseLiveGps = async () => {
    setLocatingGps(true);
    const passengerStops = stops.filter((s) => !s.isDepot);
    const result = await detectNearestStop(passengerStops);

    setUserGpsLocation({ lat: result.userLat, lng: result.userLng });
    setCurrentStopId(result.nearestStop.id);
    setGeofenceAlert(null);
    setLocatingGps(false);

    if (result.usedFallback) {
      pushToast(
        `GPS fallback — snapped to ${result.nearestStop.name}`,
        'Location unavailable or denied; turn on Indoor Demo Bypass if testing indoors.',
        'amber'
      );
    } else {
      pushToast(
        `GPS snapped to ${result.nearestStop.name}`,
        `${result.distanceKm.toFixed(2)} km from your live phone GPS coordinates.`,
        'emerald'
      );
    }
  };

  const handleSubmitDemand = (e: React.FormEvent) => {
    e.preventDefault();

    if (!indoorDemoBypass) {
      if (!userGpsLocation) {
        setGeofenceAlert(
          `200m Geofence Check: Tap "Use GPS" to verify you are within 200m of ${currentStop?.name}, or enable Indoor Demo Bypass below.`
        );
        return;
      }
      if (distanceToStopKm !== null && distanceToStopKm > GEOFENCE_RADIUS_KM) {
        const distLabel =
          distanceToStopKm < 1
            ? `${Math.round(distanceToStopKm * 1000)}m`
            : `${distanceToStopKm.toFixed(2)} km`;
        setGeofenceAlert(
          `Outside 200m stop geofence (${distLabel} from ${currentStop?.name}). Move closer, snap to your nearest stop, or enable Indoor Demo Bypass.`
        );
        return;
      }
    }

    setGeofenceAlert(null);
    submitPassengerDemand(currentStopId, destinationStopId, groupSize, preferredRoute);
    setStep(2);
  };

  const primaryWaitingDemand = currentStop?.waitingDemand ?? 0;
  const isCrowdingExceeded =
    primary
      ? primaryWaitingDemand > primary.availableCapacity || primary.availableCapacity === 0
      : false;

  const occupancyRatio = primary
    ? getOccupancyPercent(primary.bus.currentPassengers, primary.bus.capacity) / 100
    : 0;

  const mapTrackedBusId =
    step === 4
      ? activeTrackedBus?.id
      : step === 3
      ? alternative?.bus.id
      : primary?.bus.id;

  return (
    <div className="mx-auto w-full max-w-[440px] px-4 pb-[calc(env(safe-area-inset-bottom)+88px)] pt-3 sm:pt-5 md:pb-12">
      {/* Sleek Phone-Proportioned Frame Header */}
      <div className="mb-4">
        <h1 className="font-display text-[28px] font-bold leading-[1.15] tracking-tight text-white sm:text-[31px]">
          Predict the Crowd, Catch{' '}
          <span className="text-[#60A5FA]">Your Ride.</span>
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[#9CA3AF]">
          Signal your Bengaluru stop demand and track real-time BMTC seat space before boarding.
        </p>

        {/* Reference-style 4-step Minimal Pill Progress Indicator */}
        <div className="mt-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Journey steps">
            {([1, 2, 3, 4] as PassengerStep[]).map((s) => {
              const active = step === s;
              const titles = ['Search', 'Status', 'Options', 'Live Map'];
              return (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Step ${s}: ${titles[s - 1]}`}
                  onClick={() => setStep(s)}
                  className="flex min-h-[28px] items-center px-0.5"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-200 ${
                      active ? 'w-6 bg-blue-500' : 'w-1.5 bg-white/25 hover:bg-white/45'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          <span className="font-mono text-[11px] font-medium text-[#9CA3AF]">
            Step {step} of 4 · {['Demand', 'Upcoming Bus', 'Best Option', 'Live Map'][step - 1]}
          </span>
        </div>
      </div>

      {/* Live Emergency Dispatch Push Alert */}
      {emergencyDispatched && emergencyDispatch && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-[20px] border border-amber-400/40 bg-[#0E121B]/95 p-3.5">
          <div className="flex min-w-0 items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-amber-400">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-amber-200">
                Emergency Bus 24C Dispatched ·{' '}
                <span className="font-mono tabular-nums">
                  {dispatchedBus?.etaMinutes ?? emergencyDispatch.etaMinutes} min
                </span>
              </p>
              <p className="truncate text-[11px] text-[#9CA3AF]">
                To {emergencyDispatch.stopName} · {emergencyDispatch.approvedBy ?? 'Depot Officer'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (dispatchedBus) setTrackedBusId(dispatchedBus.id);
              setStep(4);
            }}
            className="min-h-[36px] shrink-0 rounded-full bg-amber-400 px-3.5 text-[11px] font-bold text-[#05070A] transition-transform active:scale-[0.98]"
          >
            Track
          </button>
        </div>
      )}

      {/* Compact Climate Hazard Strip */}
      {weather.hazardActive && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-full border border-amber-400/35 bg-[#0E121B]/90 px-3.5 py-2 text-[11px]">
          <span className="flex items-center gap-1.5 font-medium text-amber-300">
            {weather.mode === 'extreme_heat' || weather.temperatureC >= 39 ? (
              <Flame className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <CloudRain className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>
              {weather.hazardType} ({weather.temperatureC.toFixed(1)}°C)
            </span>
          </span>
          <span className="text-[#9CA3AF]">Relief active</span>
        </div>
      )}

      {/* Animated Step Content (GPU transform + opacity only) */}
      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.form
            key="step-1"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleSubmitDemand}
            className="space-y-4"
          >
            <div className="obsidian-card divide-y divide-white/10">
              <div className="p-4">
                <StopCombobox
                  label="Current Stop"
                  stops={stops}
                  value={currentStopId}
                  onChange={(id) => {
                    setCurrentStopId(id);
                    setGeofenceAlert(null);
                    if (id === destinationStopId) {
                      const fallback = stops.find((s) => !s.isDepot && s.id !== id);
                      if (fallback) setDestinationStopId(fallback.id);
                    }
                  }}
                  rightAction={
                    <button
                      type="button"
                      onClick={handleUseLiveGps}
                      disabled={locatingGps}
                      className="flex min-h-[32px] items-center gap-1.5 rounded-full border border-blue-400/40 bg-blue-500/15 px-3 py-1 text-[11px] font-semibold text-[#93C5FD] transition-colors hover:bg-blue-500/25 disabled:opacity-60"
                    >
                      <LocateFixed className="h-3 w-3" />
                      <span>{locatingGps ? 'Locating...' : 'Use GPS'}</span>
                    </button>
                  }
                />
              </div>

              <div className="p-4">
                <StopCombobox
                  label="Destination Stop"
                  stops={stops}
                  value={destinationStopId}
                  excludeStopId={currentStopId}
                  onChange={setDestinationStopId}
                />
              </div>

              {/* Group Counter */}
              <div className="flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-xs font-medium text-white">Passengers Waiting</p>
                  <p className="text-[11px] text-[#9CA3AF]">Counted toward stop queue</p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setGroupSize((g) => Math.max(1, g - 1))}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition-transform hover:border-blue-400/50 active:scale-[0.95]"
                    aria-label="Decrease passenger count"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-7 text-center font-mono text-base font-bold tabular-nums text-white">
                    {groupSize}
                  </span>
                  <button
                    type="button"
                    onClick={() => setGroupSize((g) => Math.min(15, g + 1))}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition-transform hover:border-blue-400/50 active:scale-[0.95]"
                    aria-label="Increase passenger count"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Preferred Route */}
              <div className="p-4">
                <label
                  htmlFor="preferred-route"
                  className="mb-1.5 block text-xs font-medium text-[#9CA3AF]"
                >
                  Preferred BMTC Route
                </label>
                <div className="relative">
                  <RouteIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#60A5FA]" />
                  <select
                    id="preferred-route"
                    value={preferredRoute}
                    onChange={(e) => setPreferredRoute(e.target.value)}
                    className="min-h-[48px] w-full appearance-none rounded-2xl border border-white/10 bg-[#080B11] pl-10 pr-9 text-sm text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="ANY">Any route serving this corridor</option>
                    {routes.map((r) => (
                      <option key={r.id} value={r.routeNumber}>
                        Route {r.routeNumber} — {r.origin} to {r.destination}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
                </div>
              </div>

              {/* 200m GPS Geofence & 20m TTL Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`font-semibold ${
                      isWithinGeofence ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {indoorDemoBypass
                      ? 'Indoor Bypass ON'
                      : distanceToStopKm !== null && distanceToStopKm <= GEOFENCE_RADIUS_KM
                      ? `Within 200m (${Math.round(distanceToStopKm * 1000)}m)`
                      : distanceToStopKm !== null
                      ? `${distanceToStopKm.toFixed(2)} km (>200m)`
                      : '200m GPS geofence'}
                  </span>
                  <span className="text-white/25">·</span>
                  <span className="font-mono tabular-nums text-[#9CA3AF]">
                    +{liveVotesAtStop} live 20m votes
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !indoorDemoBypass;
                    setIndoorDemoBypass(next);
                    setGeofenceAlert(null);
                    pushToast(
                      next ? 'Indoor Demo Bypass enabled' : '200m GPS Geofence enforced',
                      next
                        ? 'Demand voting allowed indoors without standing within 200m.'
                        : 'Live GPS check within 200m required before voting.',
                      next ? 'amber' : 'cyan'
                    );
                  }}
                  className={`min-h-[30px] rounded-full border px-2.5 py-1 font-semibold transition-colors ${
                    indoorDemoBypass
                      ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                      : 'border-white/15 bg-white/5 text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {indoorDemoBypass ? 'Bypass ON' : 'Indoor Bypass'}
                </button>
              </div>
            </div>

            {geofenceAlert && (
              <div
                role="alert"
                className="rounded-[20px] border border-amber-400/40 bg-[#0E121B]/95 p-4 text-xs text-amber-200"
              >
                <p className="font-medium leading-relaxed">{geofenceAlert}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleUseLiveGps}
                    className="btn-electric-pill min-h-[40px] rounded-full px-4 text-xs font-semibold text-white"
                  >
                    Detect Live GPS
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIndoorDemoBypass(true);
                      setGeofenceAlert(null);
                      pushToast(
                        'Indoor Demo Bypass enabled',
                        'You can now submit demand votes from indoors.',
                        'amber'
                      );
                    }}
                    className="min-h-[40px] rounded-full border border-white/15 bg-white/5 px-4 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    Enable Indoor Bypass
                  </button>
                </div>
              </div>
            )}

            <div>
              <button
                type="submit"
                className="btn-electric-pill flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white"
              >
                <span>Submit Demand</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <p className="mt-2.5 text-center text-[11px] text-[#9CA3AF]">
                Demand votes auto-expire in 20 min ·{' '}
                <span className="text-slate-200">Voting ≠ a seat</span>
              </p>
            </div>
          </motion.form>
        )}

        {step === 2 && primary && (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-slate-200 hover:bg-white/10"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Edit stop</span>
              </button>
              <span className="truncate pl-2 text-[#9CA3AF]">
                {currentStop?.name} → {destinationStop?.name}
              </span>
            </div>

            {/* Divided Status Card */}
            <div className="obsidian-card divide-y divide-white/10">
              {/* Row 1: Upcoming Bus & ETA */}
              <div className="flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-[11px] font-medium text-[#60A5FA]">Upcoming BMTC Bus</p>
                  <div className="mt-0.5 flex items-baseline gap-2">
                    <span className="font-display text-2xl font-bold text-white">
                      Route {primary.bus.routeNumber}
                    </span>
                    <span className="font-mono text-xs text-[#9CA3AF]">
                      {primary.bus.busCode}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="inline-flex items-center gap-1 font-mono text-xl font-bold tabular-nums text-[#60A5FA]">
                    <Clock className="h-4 w-4" />
                    {primary.etaMinutes} min
                  </span>
                  <p className="text-[11px] text-[#9CA3AF]">Live ETA</p>
                </div>
              </div>

              {/* Row 2: GPU scaleX Occupancy Bar */}
              <div className="p-4">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="text-[#9CA3AF]">
                    Onboard ({primary.bus.currentPassengers}/{primary.bus.capacity})
                  </span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      primary.availableCapacity === 0
                        ? 'text-red-400'
                        : primary.availableCapacity <= 12
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {primary.availableCapacity} seats free
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full w-full origin-left rounded-full transition-transform duration-300 ease-out ${
                      primary.availableCapacity === 0
                        ? 'bg-red-400'
                        : primary.availableCapacity <= 12
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                    style={{ transform: `scaleX(${Math.min(1, Math.max(0.03, occupancyRatio))})` }}
                  />
                </div>
              </div>

              {/* Row 3: Collapsible Formula Breakdown */}
              <div className="p-4">
                <button
                  type="button"
                  onClick={() => setFormulaOpen((o) => !o)}
                  className="flex min-h-[36px] w-full items-center justify-between text-xs font-medium text-[#60A5FA]"
                >
                  <span className="flex items-center gap-1.5">
                    <Calculator className="h-3.5 w-3.5" />
                    <span>Capacity Formula Breakdown</span>
                  </span>
                  <span className="flex items-center gap-1.5 font-mono text-[11px] text-slate-300">
                    {primary.bus.capacity} − {primary.bus.currentPassengers} +{' '}
                    {primary.bus.expectedAlighting} = {primary.availableCapacity}
                    {formulaOpen ? (
                      <ChevronUp className="h-4 w-4 text-[#9CA3AF]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#9CA3AF]" />
                    )}
                  </span>
                </button>

                {formulaOpen && (
                  <div className="mt-3 grid grid-cols-4 gap-2 text-center font-mono tabular-nums">
                    <div className="rounded-xl bg-[#080B11] p-2">
                      <p className="text-[10px] text-[#9CA3AF]">Capacity</p>
                      <p className="text-sm font-bold text-white">{primary.bus.capacity}</p>
                    </div>
                    <div className="rounded-xl bg-[#080B11] p-2">
                      <p className="text-[10px] text-[#9CA3AF]">Current</p>
                      <p className="text-sm font-bold text-amber-300">
                        −{primary.bus.currentPassengers}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#080B11] p-2">
                      <p className="text-[10px] text-[#9CA3AF]">Alighting</p>
                      <p className="text-sm font-bold text-emerald-300">
                        +{primary.bus.expectedAlighting}
                      </p>
                    </div>
                    <div className="rounded-xl bg-blue-500/15 p-2">
                      <p className="text-[10px] text-[#93C5FD]">Available</p>
                      <p className="text-sm font-bold text-[#60A5FA]">
                        {primary.availableCapacity}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Row 4: Stop Queue Pressure */}
              <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                <span className="text-[#9CA3AF]">Queue at {currentStop?.name}</span>
                <span className="font-mono font-semibold tabular-nums text-white">
                  {primaryWaitingDemand} waiting ({liveVotesAtStop} live 20m) · Voting ≠ a seat
                </span>
              </div>
            </div>

            {/* Crowding Alert or Comfortable Boarding CTA */}
            {isCrowdingExceeded ? (
              <div className="rounded-[24px] border border-red-400/35 bg-red-500/10 p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                  <div>
                    <p className="text-sm font-semibold text-red-200">
                      High crowding — bus cannot fit waiting queue
                    </p>
                    <p className="mt-1 text-xs text-red-200/80">
                      {primaryWaitingDemand} waiting vs {primary.availableCapacity} free seats on
                      Route {primary.bus.routeNumber}.
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="btn-electric-pill flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-white"
                  >
                    <span>See Alternatives</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTrackedBusId(primary.bus.id);
                      setStep(4);
                    }}
                    className="min-h-[44px] w-full rounded-full border border-white/15 bg-white/5 px-4 text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    Track Route {primary.bus.routeNumber} Anyway
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-[24px] border border-emerald-400/35 bg-emerald-500/10 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-emerald-300">
                    Comfortable boarding on Route {primary.bus.routeNumber}
                  </p>
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[#05070A]">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTrackedBusId(primary.bus.id);
                    setStep(4);
                  }}
                  className="btn-electric-pill mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-white"
                >
                  <Navigation className="h-4 w-4" />
                  <span>Track Bus {primary.bus.routeNumber}</span>
                </button>
              </div>
            )}
          </motion.div>
        )}

        {step === 3 && (
          <motion.div
            key="step-3"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-slate-200 hover:bg-white/10"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <span className="font-semibold text-emerald-400">Better Route Matched</span>
            </div>

            {/* Zentra-style Divided Comparison List Card */}
            <div className="obsidian-card divide-y divide-white/10">
              {/* Row 1: Primary Crowded Bus (Locked/Warning icon) */}
              {primary && (
                <div className="flex items-center justify-between gap-3 p-4 opacity-70">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-200">
                      Route {primary.bus.routeNumber} · {primary.bus.busCode}
                    </p>
                    <p className="mt-0.5 text-xs text-red-300">
                      {primary.availableCapacity} seats free · {primary.etaMinutes} min · Crowded
                    </p>
                  </div>
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/25 text-[#9CA3AF]"
                    aria-label="Crowded route"
                  >
                    <Lock className="h-3.5 w-3.5" />
                  </span>
                </div>
              )}

              {/* Row 2: Best Alternative Bus (Crisp white check circle) */}
              {alternative ? (
                <>
                  <div className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#60A5FA]">
                          Best Match
                        </span>
                        <span className="font-mono text-[11px] text-[#9CA3AF]">
                          {alternative.bus.busCode}
                        </span>
                      </div>
                      <p className="mt-0.5 font-display text-xl font-bold text-white">
                        Bus {alternative.bus.routeNumber} · {alternative.availableCapacity} free
                      </p>
                      <p className="mt-0.5 text-xs text-[#9CA3AF]">{alternative.route.name}</p>
                    </div>
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[#05070A]"
                      aria-label="Recommended bus"
                    >
                      <Check className="h-4 w-4 stroke-[3]" />
                    </span>
                  </div>

                  {/* Row 3: Telemetry guarantees with crisp checkmarks */}
                  <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div>
                      <p className="font-semibold text-white">
                        {alternative.etaMinutes} min ETA · Same corridor
                      </p>
                      <p className="text-[11px] text-[#9CA3AF]">
                        Verified seat availability · {alternative.crowdLevel} crowd
                      </p>
                    </div>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[#05070A]">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  </div>
                </>
              ) : (
                <div className="p-4 text-xs text-[#9CA3AF]">
                  Regular buses are near capacity. Watch the live map for Depot relief dispatch
                  (Bus 24C).
                </div>
              )}
            </div>

            {alternative && (
              <button
                type="button"
                onClick={() => {
                  setTrackedBusId(alternative.bus.id);
                  setStep(4);
                }}
                className="btn-electric-pill flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white"
              >
                <Navigation className="h-4 w-4" />
                <span>Track Bus {alternative.bus.routeNumber}</span>
              </button>
            )}
          </motion.div>
        )}

        {step === 4 && (
          <motion.div
            key="step-4"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-slate-200 hover:bg-white/10"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Options</span>
              </button>
              <span className="font-semibold text-[#60A5FA]">Live GPS Corridor</span>
            </div>

            {/* Interactive Leaflet Map (~55% viewport height) */}
            <BengaluruMap
              mode="passenger"
              stops={stops}
              stopsById={stopsById}
              routes={routes}
              routesById={routesById}
              buses={buses}
              trafficDelays={trafficDelays}
              focusStopId={currentStopId}
              destinationStopId={destinationStopId}
              trackedBusId={mapTrackedBusId}
              userGpsLocation={userGpsLocation}
              activeDispatch={emergencyDispatch}
              onSelectStop={(id) => setCurrentStopId(id)}
              heightClass="h-[340px] sm:h-[400px]"
              resizeTrigger={step}
            />

            {/* Obsidian Bottom Telemetry Sheet */}
            {activeTrackedBus && (
              <div className="obsidian-card divide-y divide-white/10">
                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full border border-blue-400/30 bg-blue-500/15 text-[#60A5FA]">
                      <Bus className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-display text-lg font-bold text-white">
                        Route {activeTrackedBus.routeNumber}
                      </p>
                      <p className="font-mono text-[11px] text-[#9CA3AF]">
                        {activeTrackedBus.busCode}
                        {activeTrackedBus.liveGpsActive ? ' · LIVE PHONE GPS' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-xl font-bold tabular-nums text-[#60A5FA]">
                      {activeTrackedBus.etaMinutes} min
                    </p>
                    <p className="font-mono text-xs font-semibold tabular-nums text-emerald-400">
                      {Math.max(
                        0,
                        activeTrackedBus.capacity -
                          activeTrackedBus.currentPassengers +
                          activeTrackedBus.expectedAlighting
                      )}{' '}
                      seats free
                    </p>
                  </div>
                </div>

                {relevantTrafficDelay && (
                  <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                    <span className="flex items-center gap-2 font-medium text-amber-300">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      Delay ahead (+{relevantTrafficDelay.delayMinutes} min)
                    </span>
                    <span className="truncate text-[#9CA3AF]">{relevantTrafficDelay.reason}</span>
                  </div>
                )}

                <div className="flex items-center justify-between px-4 py-3 text-xs text-[#9CA3AF]">
                  <span>Boarding at {currentStop?.name}</span>
                  <span>Voting ≠ a seat</span>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Always-Visible Compact Bengaluru Live Map Preview during Steps 1-3 */}
      {step !== 4 && (
        <div className="mt-5 obsidian-card p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Bengaluru Live Corridor Map
              </h2>
              <p className="text-[11px] text-[#9CA3AF]">
                {currentStop?.name} → {destinationStop?.name}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="min-h-[32px] rounded-full border border-white/15 bg-white/5 px-3 text-[11px] font-semibold text-[#93C5FD] hover:bg-white/10"
            >
              Expand
            </button>
          </div>

          <BengaluruMap
            mode="passenger"
            stops={stops}
            stopsById={stopsById}
            routes={routes}
            routesById={routesById}
            buses={buses}
            trafficDelays={trafficDelays}
            focusStopId={currentStopId}
            destinationStopId={destinationStopId}
            trackedBusId={mapTrackedBusId}
            userGpsLocation={userGpsLocation}
            activeDispatch={emergencyDispatch}
            onSelectStop={(id) => setCurrentStopId(id)}
            heightClass="h-[340px]"
            resizeTrigger={step}
          />
        </div>
      )}

      {/* Mobile Sticky Bottom Navigation Bar (44px+ touch targets, safe area aware) */}
      <nav
        aria-label="Passenger journey steps"
        className="fixed bottom-0 left-0 right-0 z-[800] grid h-16 grid-cols-4 border-t border-white/10 bg-[#05070A]/95 px-2 pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <button
          type="button"
          onClick={() => setStep(1)}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            step === 1 ? 'text-[#60A5FA]' : 'text-[#9CA3AF]'
          }`}
        >
          <LocateFixed className="h-4 w-4" />
          <span>Search</span>
        </button>
        <button
          type="button"
          onClick={() => setStep(2)}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            step === 2 ? 'text-[#60A5FA]' : 'text-[#9CA3AF]'
          }`}
        >
          <Bus className="h-4 w-4" />
          <span>Status</span>
        </button>
        <button
          type="button"
          onClick={() => setStep(3)}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            step === 3 ? 'text-[#60A5FA]' : 'text-[#9CA3AF]'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Options</span>
        </button>
        <button
          type="button"
          onClick={() => setStep(4)}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            step === 4 ? 'text-[#60A5FA]' : 'text-[#9CA3AF]'
          }`}
        >
          <Navigation className="h-4 w-4" />
          <span>Live Map</span>
        </button>
      </nav>
    </div>
  );
};
