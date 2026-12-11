import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bus,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudRain,
  Flame,
  LocateFixed,
  Minus,
  Navigation,
  Plus,
  Route as RouteIcon,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useTransit } from '../context/TransitContext';
import {
  evaluateBusesForJourney,
  getOccupancyPercent,
} from '../utils/transitMath';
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
          `200m Geofence Check: Tap "Use My Live GPS" to verify you are within 200m of ${currentStop?.name}, or enable Indoor Demo Bypass below.`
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
    primary ? primaryWaitingDemand > primary.availableCapacity || primary.availableCapacity === 0 : false;

  const stepLabels: { id: PassengerStep; label: string }[] = [
    { id: 1, label: '1. Search' },
    { id: 2, label: '2. Status' },
    { id: 3, label: '3. Options' },
    { id: 4, label: '4. Live Map' },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-24 pt-4 sm:px-6 lg:pb-10 lg:pt-6">
      {/* Live Emergency Dispatch Push Notification Banner */}
      {emergencyDispatched && emergencyDispatch && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 flex flex-col justify-between gap-3 rounded-2xl border border-amber-400/45 bg-amber-500/15 p-3.5 backdrop-blur-md sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/25 text-amber-300">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-amber-200">
                Emergency Bus 24C Dispatched! Arriving at {emergencyDispatch.stopName} in{' '}
                <span className="font-mono tabular-nums">
                  {dispatchedBus?.etaMinutes ?? emergencyDispatch.etaMinutes} min
                </span>
                .
              </p>
              <p className="text-xs text-amber-200/80">
                Approved by {emergencyDispatch.approvedBy ?? 'Depot Officer'} · Shantinagar Depot relief fleet active
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (dispatchedBus) setTrackedBusId(dispatchedBus.id);
              setStep(4);
            }}
            className="min-h-[40px] shrink-0 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-[#071324] transition hover:bg-amber-300"
          >
            Track Bus 24C
          </button>
        </motion.div>
      )}

      {/* Weather Advisory Bar if active */}
      {weather.hazardActive && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-[#112240]/90 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-amber-300">
            {weather.mode === 'extreme_heat' || weather.temperatureC >= 39 ? (
              <Flame className="h-4 w-4 shrink-0" />
            ) : (
              <CloudRain className="h-4 w-4 shrink-0" />
            )}
            <span className="font-medium">
              Bengaluru Climate Advisory: {weather.hazardType} ({weather.temperatureC.toFixed(1)}°C)
            </span>
          </div>
          <span className="text-slate-400">Priority relief bus standby enabled</span>
        </div>
      )}

      {/* Step Indicator Strip */}
      <div className="mb-5 flex items-center justify-between gap-2 overflow-x-auto rounded-xl border border-white/10 bg-[#112240]/75 p-1.5">
        {stepLabels.map((s) => {
          const active = step === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`min-h-[40px] flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-[#00D2C6] text-[#071324] shadow-sm'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Responsive 2-column layout: Live Map is always visible on all viewports */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Main 4-step Passenger Flow Column */}
        <div className={`lg:col-span-5 lg:order-1 ${step === 4 ? 'order-2' : 'order-1'}`}>
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.form
                key="step-1"
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={{ duration: 0.18 }}
                onSubmit={handleSubmitDemand}
                className="rounded-2xl border border-white/10 bg-[#112240]/90 p-5 shadow-xl backdrop-blur-md"
              >
                <div className="mb-4">
                  <p className="text-xs font-medium text-[#00D2C6]">BMTC Smart Boarding</p>
                  <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
                    Where are you waiting?
                  </h1>
                  <p className="mt-1 text-xs text-slate-400">
                    Signal your stop demand and check live seat availability before boarding.
                  </p>
                </div>

                <div className="space-y-4">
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
                        className="flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#00D2C6]/40 bg-[#00D2C6]/10 px-2.5 py-1 text-[11px] font-semibold text-[#00D2C6] transition hover:bg-[#00D2C6]/20 disabled:opacity-60"
                      >
                        <LocateFixed className="h-3.5 w-3.5" />
                        <span>{locatingGps ? 'Locating...' : 'Use My Live GPS'}</span>
                      </button>
                    }
                  />

                  <StopCombobox
                    label="Destination Stop"
                    stops={stops}
                    value={destinationStopId}
                    excludeStopId={currentStopId}
                    onChange={setDestinationStopId}
                  />

                  {/* Group Counter */}
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Passengers waiting with you
                    </label>
                    <div className="flex min-h-[52px] items-center justify-between rounded-xl border border-white/12 bg-[#0B192C] px-3.5 py-2">
                      <div className="flex items-center gap-2.5 text-sm text-slate-200">
                        <Users className="h-4 w-4 text-[#00D2C6]" />
                        <span>Group size</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setGroupSize((g) => Math.max(1, g - 1))}
                          className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/12 bg-[#112240] text-slate-200 transition hover:border-[#00D2C6] hover:text-white"
                          aria-label="Decrease passenger count"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-8 text-center font-mono text-base font-bold tabular-nums text-white">
                          {groupSize}
                        </span>
                        <button
                          type="button"
                          onClick={() => setGroupSize((g) => Math.min(15, g + 1))}
                          className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/12 bg-[#112240] text-slate-200 transition hover:border-[#00D2C6] hover:text-white"
                          aria-label="Increase passenger count"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Preferred Route Selector */}
                  <div>
                    <label
                      htmlFor="preferred-route"
                      className="mb-1.5 block text-xs font-medium text-slate-300"
                    >
                      Preferred Route (optional)
                    </label>
                    <div className="relative">
                      <RouteIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <select
                        id="preferred-route"
                        value={preferredRoute}
                        onChange={(e) => setPreferredRoute(e.target.value)}
                        className="min-h-[48px] w-full appearance-none rounded-xl border border-white/12 bg-[#0B192C] pl-10 pr-9 text-sm text-white focus:border-[#00D2C6] focus:outline-none"
                      >
                        <option value="ANY">Any route serving this corridor</option>
                        {routes.map((r) => (
                          <option key={r.id} value={r.routeNumber}>
                            Route {r.routeNumber} — {r.origin} to {r.destination}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    </div>
                  </div>
                </div>

                {/* 200m GPS Geofence & 20-min Expiring Vote Status */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B192C]/85 px-3.5 py-2.5 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2 text-slate-300">
                    <span
                      className={`font-semibold ${
                        isWithinGeofence ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {indoorDemoBypass
                        ? 'Indoor Demo Bypass ON'
                        : distanceToStopKm !== null && distanceToStopKm <= GEOFENCE_RADIUS_KM
                        ? `Within 200m (${Math.round(distanceToStopKm * 1000)}m)`
                        : distanceToStopKm !== null
                        ? `GPS ${distanceToStopKm.toFixed(2)} km away (>200m)`
                        : '200m GPS geofence active'}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="font-mono tabular-nums text-slate-300">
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
                    className={`rounded-md border px-2 py-1 font-semibold transition ${
                      indoorDemoBypass
                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                        : 'border-white/15 bg-white/5 text-slate-300 hover:text-white'
                    }`}
                  >
                    {indoorDemoBypass ? 'Bypass ON' : 'Indoor Bypass'}
                  </button>
                </div>

                {geofenceAlert && (
                  <div
                    role="alert"
                    className="mt-3 rounded-xl border border-amber-500/45 bg-amber-500/12 p-3.5 text-xs text-amber-200"
                  >
                    <p className="font-medium leading-relaxed">{geofenceAlert}</p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleUseLiveGps}
                        className="min-h-[36px] rounded-lg bg-[#00D2C6] px-3 py-1.5 text-[11px] font-bold text-[#071324] hover:bg-[#19e3d7]"
                      >
                        Detect Live GPS (200m Check)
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
                        className="min-h-[36px] rounded-lg border border-amber-400/45 bg-amber-400/15 px-3 py-1.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/25"
                      >
                        Enable Indoor Demo Bypass
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-4">
                  <button
                    type="submit"
                    className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#00D2C6] px-5 py-3 text-sm font-bold text-[#071324] shadow-lg shadow-[#00D2C6]/20 transition hover:bg-[#19e3d7] active:scale-[0.99]"
                  >
                    <span>Submit Demand</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <p className="mt-2.5 text-center text-xs font-medium text-slate-400">
                    Votes auto-expire after 20 min.{' '}
                    <span className="text-slate-200">Voting ≠ a seat.</span>
                  </p>
                </div>
              </motion.form>
            )}

            {step === 2 && primary && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.18 }}
                className="space-y-4 rounded-2xl border border-white/10 bg-[#112240]/90 p-5 shadow-xl backdrop-blur-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Edit stop
                  </button>
                  <span className="text-xs text-slate-400">
                    {currentStop?.name} → {destinationStop?.name}
                  </span>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B192C] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-slate-400">Upcoming BMTC Bus</p>
                      <div className="mt-1 flex items-baseline gap-2.5">
                        <span className="font-display text-2xl font-bold text-white">
                          Route {primary.bus.routeNumber}
                        </span>
                        <span className="font-mono text-xs text-slate-400">
                          {primary.bus.busCode}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums text-[#00D2C6]">
                        <Clock className="h-4 w-4" />
                        {primary.etaMinutes} min
                      </span>
                      <p className="text-[11px] text-slate-400">Live ETA</p>
                    </div>
                  </div>

                  {/* Animated Occupancy Progress Bar */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="text-slate-300">
                        Onboard occupancy ({primary.bus.currentPassengers}/{primary.bus.capacity})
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
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{
                          width: `${getOccupancyPercent(
                            primary.bus.currentPassengers,
                            primary.bus.capacity
                          )}%`,
                        }}
                        transition={{ duration: 0.5, ease: 'easeOut' }}
                        className={`h-full rounded-full ${
                          primary.availableCapacity === 0
                            ? 'bg-red-500'
                            : primary.availableCapacity <= 12
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Expandable Formula Breakdown */}
                  <div className="mt-3 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => setFormulaOpen((o) => !o)}
                      className="flex min-h-[36px] w-full items-center justify-between text-xs font-medium text-[#00D2C6] hover:underline"
                    >
                      <span className="flex items-center gap-1.5">
                        <Calculator className="h-3.5 w-3.5" />
                        How is this calculated?
                      </span>
                      {formulaOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>

                    {formulaOpen && (
                      <div className="mt-2.5 rounded-lg border border-white/10 bg-[#112240]/70 p-3 text-xs">
                        <p className="font-medium text-slate-200">
                          Estimated Available Capacity at Next Stop = Bus Capacity − Current
                          Passengers + Expected Passengers Getting Down
                        </p>
                        <div className="mt-2.5 grid grid-cols-4 gap-2 text-center font-mono tabular-nums">
                          <div className="rounded-md bg-[#071324] p-2">
                            <p className="text-[10px] text-slate-400">Capacity</p>
                            <p className="text-sm font-bold text-white">{primary.bus.capacity}</p>
                          </div>
                          <div className="rounded-md bg-[#071324] p-2">
                            <p className="text-[10px] text-slate-400">Current</p>
                            <p className="text-sm font-bold text-amber-300">
                              −{primary.bus.currentPassengers}
                            </p>
                          </div>
                          <div className="rounded-md bg-[#071324] p-2">
                            <p className="text-[10px] text-slate-400">Alighting</p>
                            <p className="text-sm font-bold text-emerald-300">
                              +{primary.bus.expectedAlighting}
                            </p>
                          </div>
                          <div className="rounded-md bg-[#00D2C6]/15 p-2">
                            <p className="text-[10px] text-[#00D2C6]">Available</p>
                            <p className="text-sm font-bold text-[#00D2C6]">
                              {primary.availableCapacity}
                            </p>
                          </div>
                        </div>
                        <p className="mt-2 text-[11px] text-slate-400">
                          Stop demand votes ({primaryWaitingDemand} waiting) measure queue pressure
                          only · Voting ≠ a seat.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Queue Demand vs Available Seats */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B192C]/80 px-4 py-3 text-xs">
                  <span className="text-slate-300">
                    Waiting demand at {currentStop?.name}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-white">
                    {primaryWaitingDemand} waiting ({liveVotesAtStop} live 20m) · Voting ≠ a seat
                  </span>
                </div>

                {isCrowdingExceeded ? (
                  <div className="rounded-xl border border-red-500/40 bg-red-500/12 p-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                      <div>
                        <p className="text-sm font-semibold text-red-200">
                          High crowding — This bus cannot accommodate all waiting passengers
                        </p>
                        <p className="mt-1 text-xs text-red-200/80">
                          {primaryWaitingDemand} waiting passengers vs{' '}
                          <span className="font-mono font-semibold tabular-nums">
                            {primary.availableCapacity}
                          </span>{' '}
                          estimated seats free on Route {primary.bus.routeNumber}.
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-red-500 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-red-400"
                      >
                        <span>See alternatives</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTrackedBusId(primary.bus.id);
                          setStep(4);
                        }}
                        className="min-h-[46px] rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                      >
                        Track {primary.bus.routeNumber}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
                    <div className="flex items-center gap-2.5 text-emerald-300">
                      <CheckCircle2 className="h-5 w-5 shrink-0" />
                      <p className="text-sm font-semibold">
                        Comfortable boarding available on Route {primary.bus.routeNumber}
                      </p>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTrackedBusId(primary.bus.id);
                          setStep(4);
                        }}
                        className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#00D2C6] px-4 py-2.5 text-xs font-bold text-[#071324]"
                      >
                        <Navigation className="h-4 w-4" />
                        Track Bus {primary.bus.routeNumber}
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.18 }}
                className="space-y-4 rounded-2xl border border-white/10 bg-[#112240]/90 p-5 shadow-xl backdrop-blur-md"
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to status
                  </button>
                  <span className="text-xs font-medium text-emerald-400">Better option found</span>
                </div>

                {/* Dimmed Summary of Full Primary Bus */}
                {primary && (
                  <div className="rounded-xl border border-white/10 bg-[#0B192C]/60 p-3.5 opacity-70">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-300">
                        Route {primary.bus.routeNumber} (Crowded)
                      </span>
                      <span className="font-mono text-red-400">
                        {primary.availableCapacity} seats free · {primary.etaMinutes} min
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {primaryWaitingDemand} passengers waiting · Likely full before boarding
                    </p>
                  </div>
                )}

                {/* Highlighted Green-Bordered Best Alternative Card */}
                {alternative ? (
                  <div className="rounded-2xl border-2 border-emerald-500/70 bg-emerald-500/10 p-4 shadow-lg">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-emerald-400">
                        Best alternative
                      </span>
                      <span className="font-mono text-xs text-slate-300">
                        {alternative.bus.busCode}
                      </span>
                    </div>

                    <div className="mt-2 flex items-baseline justify-between gap-3">
                      <div>
                        <h2 className="font-display text-2xl font-bold text-white">
                          Bus {alternative.bus.routeNumber}
                        </h2>
                        <p className="text-xs text-slate-300">{alternative.route.name}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-xl font-bold tabular-nums text-emerald-300">
                          {alternative.etaMinutes} min ETA
                        </p>
                        <p className="font-mono text-xs font-semibold tabular-nums text-white">
                          {alternative.availableCapacity} seats free
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-500/20 pt-3">
                      <span className="text-xs text-slate-200">
                        Crowd level:{' '}
                        <strong className="text-emerald-300">{alternative.crowdLevel}</strong>
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                        <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
                          Space
                        </span>
                        <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
                          Nearby
                        </span>
                        <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
                          Same direction
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setTrackedBusId(alternative.bus.id);
                        setStep(4);
                      }}
                      className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#00D2C6] px-5 py-3 text-sm font-bold text-[#071324] shadow-lg shadow-[#00D2C6]/20 transition hover:bg-[#19e3d7]"
                    >
                      <Navigation className="h-4 w-4" />
                      <span>Track Bus</span>
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/10 bg-[#0B192C] p-4 text-xs text-slate-300">
                    All regular routes are currently full. Watch the live map for Depot relief
                    dispatches.
                  </div>
                )}
              </motion.div>
            )}

            {step === 4 && (
              <motion.div
                key="step-4"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.18 }}
                className="space-y-4 rounded-2xl border border-white/10 bg-[#112240]/90 p-5 shadow-xl backdrop-blur-md"
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Options
                  </button>
                  <span className="text-xs font-semibold text-[#00D2C6]">Live GPS Tracking</span>
                </div>

                {/* Traffic Delay Alert Card */}
                {relevantTrafficDelay && (
                  <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/12 p-3.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div className="text-xs">
                      <p className="font-semibold text-amber-200">
                        Traffic delay ahead · ETA updated (+{relevantTrafficDelay.delayMinutes}{' '}
                        min)
                      </p>
                      <p className="mt-0.5 text-amber-200/80">{relevantTrafficDelay.reason}</p>
                    </div>
                  </div>
                )}

                {/* Bottom Sheet Live Telemetry Summary */}
                {activeTrackedBus && (
                  <div className="rounded-xl border border-white/10 bg-[#0B192C] p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#00D2C6]/15 text-[#00D2C6]">
                          <Bus className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-display text-lg font-bold text-white">
                            Route {activeTrackedBus.routeNumber}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400">
                            {activeTrackedBus.busCode}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-xl font-bold tabular-nums text-[#00D2C6]">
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

                    <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-slate-400">
                      <span>Boarding at {currentStop?.name}</span>
                      <span>Voting ≠ a seat</span>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Unified Live Interactive Bengaluru Map (Always visible on Mobile, Tablet, and Desktop) */}
        <div className={`lg:col-span-7 lg:order-2 ${step === 4 ? 'order-1' : 'order-2'}`}>
          <div className="rounded-2xl border border-white/10 bg-[#112240]/80 p-4 shadow-xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Bengaluru Live Transit Corridor Map
                </h2>
                <p className="text-xs text-slate-400">
                  {currentStop?.name} to {destinationStop?.name} · Real-time bus telemetry every 2s
                </p>
              </div>
              <div className="text-right font-mono text-xs text-slate-300">
                <span>{weather.conditionLabel}</span> ·{' '}
                <span className="tabular-nums">{weather.temperatureC.toFixed(1)}°C</span>
              </div>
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
              trackedBusId={
                step === 4
                  ? activeTrackedBus?.id
                  : step === 3
                  ? alternative?.bus.id
                  : primary?.bus.id
              }
              userGpsLocation={userGpsLocation}
              activeDispatch={emergencyDispatch}
              onSelectStop={(id) => setCurrentStopId(id)}
              heightClass="h-[360px] sm:h-[420px] lg:h-[490px]"
            />

            {relevantTrafficDelay && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                <span className="flex items-center gap-2 font-medium text-amber-200">
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                  Traffic delay ahead · ETA updated (+{relevantTrafficDelay.delayMinutes} min)
                </span>
                <span className="text-amber-200/75">{relevantTrafficDelay.reason}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Step Bar (<= 15% viewport height) */}
      <nav
        aria-label="Passenger journey steps"
        className="fixed bottom-0 left-0 right-0 z-[800] grid h-16 grid-cols-4 border-t border-white/10 bg-[#071324]/95 px-2 backdrop-blur-md lg:hidden"
      >
        <button
          type="button"
          onClick={() => setStep(1)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            step === 1 ? 'text-[#00D2C6]' : 'text-slate-400'
          }`}
        >
          <MapPinIcon active={step === 1} />
          <span>Search</span>
        </button>
        <button
          type="button"
          onClick={() => setStep(2)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            step === 2 ? 'text-[#00D2C6]' : 'text-slate-400'
          }`}
        >
          <Bus className="h-4 w-4" />
          <span>Status</span>
        </button>
        <button
          type="button"
          onClick={() => setStep(3)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            step === 3 ? 'text-[#00D2C6]' : 'text-slate-400'
          }`}
        >
          <RouteIcon className="h-4 w-4" />
          <span>Options</span>
        </button>
        <button
          type="button"
          onClick={() => setStep(4)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            step === 4 ? 'text-[#00D2C6]' : 'text-slate-400'
          }`}
        >
          <Navigation className="h-4 w-4" />
          <span>Live Map</span>
        </button>
      </nav>
    </div>
  );
};

function MapPinIcon({ active }: { active: boolean }) {
  return <LocateFixed className={`h-4 w-4 ${active ? 'text-[#00D2C6]' : 'text-slate-400'}`} />;
}
