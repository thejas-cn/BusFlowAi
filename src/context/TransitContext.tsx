import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BENGALURU_ROUTES,
  BENGALURU_STOPS,
  DEFAULT_OFFICIAL_GMAILS,
  DEFAULT_SETUP_PIN,
  INITIAL_BUSES,
  INITIAL_TRAFFIC_DELAYS,
} from '../data/bengaluruNetwork';
import {
  BusRoute,
  BusStop,
  BusVehicle,
  DemandVoteRecord,
  DemoPresetId,
  DepotAuthState,
  EmergencyDispatchRequest,
  PassengerJourneyQuery,
  ToastItem,
  TrafficDelaySegment,
  WeatherMode,
  WeatherState,
} from '../types/transit';
import { calculateAvailableCapacity, haversineDistanceKm } from '../utils/transitMath';
import { fetchLiveWeather } from '../services/liveServices';
import {
  isFirebaseConfigured,
  pushDemandVote,
  removeVote,
  signInWithGoogleDepot,
  signOutDepot,
  subscribePath,
  updatePath,
  writePath,
} from '../services/firebaseSync';

const STORAGE_KEY = 'busflowai_bengaluru_state_v3';
const DEFAULT_CONDUCTOR_PIN = '1234';
const VOTE_TTL_MS = 20 * 60 * 1000; // 20 minutes auto-expiry

interface PersistedData {
  stops: BusStop[];
  routes: BusRoute[];
  buses: BusVehicle[];
  trafficDelays: TrafficDelaySegment[];
  weatherMode: WeatherMode;
  dispatchRequests: EmergencyDispatchRequest[];
  demandVotes: DemandVoteRecord[];
  indoorDemoBypass: boolean;
  auth: DepotAuthState;
}

interface TransitContextValue {
  stops: BusStop[];
  stopsById: Record<string, BusStop>;
  routes: BusRoute[];
  routesById: Record<string, BusRoute>;
  buses: BusVehicle[];
  trafficDelays: TrafficDelaySegment[];
  weather: WeatherState;
  weatherLoading: boolean;
  dispatchRequests: EmergencyDispatchRequest[];
  activeDispatchForStop: (stopId: string) => EmergencyDispatchRequest | undefined;
  demandVotes: DemandVoteRecord[];
  activeVotesForStop: (stopId: string) => number;
  passengerQuery: PassengerJourneyQuery;
  setPassengerQuery: React.Dispatch<React.SetStateAction<PassengerJourneyQuery>>;
  userGpsLocation: { lat: number; lng: number; accuracy?: number } | null;
  setUserGpsLocation: React.Dispatch<
    React.SetStateAction<{ lat: number; lng: number; accuracy?: number } | null>
  >;
  indoorDemoBypass: boolean;
  setIndoorDemoBypass: (enabled: boolean) => void;
  cloudSyncEnabled: boolean;
  lastCloudSyncAt: string | null;
  toasts: ToastItem[];
  pushToast: (title: string, description: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  submitPassengerDemand: (
    stopId: string,
    destinationStopId: string,
    groupSize: number,
    preferredRoute: string
  ) => void;
  setWeatherMode: (mode: WeatherMode) => void;
  refreshLiveWeather: () => Promise<void>;
  updateBusOccupancy: (
    busId: string,
    updates: Partial<Pick<BusVehicle, 'currentPassengers' | 'expectedAlighting' | 'capacity'>>
  ) => void;
  updateBusLiveGps: (busId: string, lat: number, lng: number, active: boolean) => void;
  approveEmergencyDispatch: (requestId: string) => void;
  advanceDispatchStage: (requestId: string) => void;
  createManualDispatchRequest: (stopId: string) => void;
  applyDemoPreset: (preset: DemoPresetId) => void;
  addCustomBus: (payload: {
    busCode: string;
    routeNumber: string;
    routeName?: string;
    originStopId: string;
    destinationStopId: string;
    capacity: number;
    currentPassengers: number;
    expectedAlighting: number;
  }) => void;
  importCustomDataset: (rawText: string, format: 'json' | 'csv') => { ok: boolean; message: string };
  auth: DepotAuthState;
  loginDepotOfficer: (email: string, pin?: string) => { ok: boolean; error?: string };
  loginDepotWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  logoutDepotOfficer: () => void;
  verifySetupPin: (pin: string) => boolean;
  verifyConductorPin: (pin: string) => boolean;
  updateConductorPin: (newPin: string) => { ok: boolean; error?: string };
  addAuthorizedEmail: (email: string) => { ok: boolean; error?: string };
  updateAuthorizedEmail: (oldEmail: string, newEmail: string) => { ok: boolean; error?: string };
  removeAuthorizedEmail: (email: string) => { ok: boolean; error?: string };
  updateSetupPin: (newPin: string) => { ok: boolean; error?: string };
}

const TransitContext = createContext<TransitContextValue | null>(null);

function buildWeatherFromMode(mode: WeatherMode, liveData?: Partial<WeatherState>): WeatherState {
  const now = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  if (mode === 'heavy_rain') {
    return {
      mode,
      temperatureC: 23.4,
      precipitationMm: 14.8,
      weatherCode: 65,
      conditionLabel: 'Heavy rain',
      hazardActive: true,
      hazardType: 'Heavy rain · hazard active',
      source: 'demo-override',
      lastUpdated: now,
    };
  }
  if (mode === 'extreme_heat') {
    return {
      mode,
      temperatureC: 40.2,
      precipitationMm: 0,
      weatherCode: 0,
      conditionLabel: 'Extreme heat',
      hazardActive: true,
      hazardType: 'Extreme heat (>39°C) · hazard active',
      source: 'demo-override',
      lastUpdated: now,
    };
  }
  if (mode === 'clear') {
    return {
      mode,
      temperatureC: 27.1,
      precipitationMm: 0,
      weatherCode: 1,
      conditionLabel: 'Clear skies',
      hazardActive: false,
      hazardType: null,
      source: 'demo-override',
      lastUpdated: now,
    };
  }
  return {
    mode: 'live',
    temperatureC: liveData?.temperatureC ?? 26.8,
    precipitationMm: liveData?.precipitationMm ?? 0,
    weatherCode: liveData?.weatherCode ?? 2,
    conditionLabel: liveData?.conditionLabel ?? 'Partly cloudy',
    hazardActive: liveData?.hazardActive ?? false,
    hazardType: liveData?.hazardType ?? null,
    source: 'open-meteo',
    lastUpdated: liveData?.lastUpdated ?? now,
  };
}

function createInitialDispatchRequests(): EmergencyDispatchRequest[] {
  return [
    {
      id: 'disp-stp001-01',
      stopId: 'STP001',
      stopName: 'KR Market',
      routeNumber: '12A',
      standbyBusId: 'BUS-24C',
      standbyBusCode: 'KA-57-F-2409 (Bus 24C)',
      hazardType: 'High crowding (70 waiting) · Route 12A near capacity',
      priority: 'Very high',
      recommendedAction: 'Dispatch Bus 24C from Depot 7 (Subhashnagar)',
      approvalRole: 'Depot officer',
      stage: 'officer_review',
      etaMinutes: 6,
      createdAt: new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    },
  ];
}

function loadInitialPersistedState(): PersistedData {
  const now = Date.now();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      if (parsed.stops && parsed.routes && parsed.buses) {
        return {
          stops: parsed.stops,
          routes: parsed.routes,
          buses: parsed.buses,
          trafficDelays: parsed.trafficDelays ?? INITIAL_TRAFFIC_DELAYS,
          weatherMode: parsed.weatherMode ?? 'live',
          dispatchRequests: parsed.dispatchRequests ?? createInitialDispatchRequests(),
          demandVotes: (parsed.demandVotes ?? []).filter((v) => v.expiresAt > now),
          indoorDemoBypass: parsed.indoorDemoBypass ?? false,
          auth: {
            isAuthenticated: parsed.auth?.isAuthenticated ?? false,
            officerEmail: parsed.auth?.officerEmail ?? null,
            authorizedEmails:
              parsed.auth?.authorizedEmails && parsed.auth.authorizedEmails.length > 0
                ? parsed.auth.authorizedEmails
                : DEFAULT_OFFICIAL_GMAILS,
            setupPin: parsed.auth?.setupPin ?? DEFAULT_SETUP_PIN,
            conductorPin: parsed.auth?.conductorPin ?? DEFAULT_CONDUCTOR_PIN,
          },
        };
      }
    }
  } catch {
    // Fall back to canonical initial JSON dataset
  }
  return {
    stops: BENGALURU_STOPS,
    routes: BENGALURU_ROUTES,
    buses: INITIAL_BUSES,
    trafficDelays: INITIAL_TRAFFIC_DELAYS,
    weatherMode: 'live',
    dispatchRequests: createInitialDispatchRequests(),
    demandVotes: [],
    indoorDemoBypass: false,
    auth: {
      isAuthenticated: false,
      officerEmail: null,
      authorizedEmails: DEFAULT_OFFICIAL_GMAILS,
      setupPin: DEFAULT_SETUP_PIN,
      conductorPin: DEFAULT_CONDUCTOR_PIN,
    },
  };
}

export const TransitProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = useMemo(() => loadInitialPersistedState(), []);
  const cloudSyncEnabled = useMemo(() => isFirebaseConfigured(), []);

  const [baseStops, setBaseStops] = useState<BusStop[]>(initial.stops);
  const [routes, setRoutes] = useState<BusRoute[]>(initial.routes);
  const [buses, setBuses] = useState<BusVehicle[]>(initial.buses);
  const [trafficDelays, setTrafficDelays] = useState<TrafficDelaySegment[]>(initial.trafficDelays);
  const [weatherMode, setWeatherModeState] = useState<WeatherMode>(initial.weatherMode);
  const [liveWeatherCache, setLiveWeatherCache] = useState<Partial<WeatherState>>({});
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);
  const [dispatchRequests, setDispatchRequests] = useState<EmergencyDispatchRequest[]>(
    initial.dispatchRequests
  );
  const [demandVotes, setDemandVotes] = useState<DemandVoteRecord[]>(initial.demandVotes);
  const [indoorDemoBypass, setIndoorDemoBypassState] = useState<boolean>(initial.indoorDemoBypass);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const [auth, setAuth] = useState<DepotAuthState>(initial.auth);

  const [passengerQuery, setPassengerQuery] = useState<PassengerJourneyQuery>({
    currentStopId: 'STP001',
    destinationStopId: 'STP002',
    waitingGroupSize: 2,
    preferredRoute: 'ANY',
    submitted: false,
  });

  const [userGpsLocation, setUserGpsLocation] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
  } | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastCounter = useRef(0);

  const pushToast = useCallback(
    (title: string, description: string, tone: ToastItem['tone'] = 'cyan') => {
      const id = `toast-${Date.now()}-${++toastCounter.current}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4800);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Auto-expire 20-minute passenger demand votes every 15 seconds
  useEffect(() => {
    const prune = () => {
      const now = Date.now();
      setDemandVotes((prev) => {
        const filtered = prev.filter((v) => v.expiresAt > now);
        return filtered.length === prev.length ? prev : filtered;
      });
    };
    const timer = window.setInterval(prune, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Merge baseStops + active unexpired 20-minute demandVotes per stop
  const stops = useMemo<BusStop[]>(() => {
    const now = Date.now();
    const voteSumByStop: Record<string, number> = {};
    for (const v of demandVotes) {
      if (v.expiresAt > now) {
        voteSumByStop[v.stopId] = (voteSumByStop[v.stopId] ?? 0) + v.count;
      }
    }
    return baseStops.map((s): BusStop => {
      if (s.isDepot) return s;
      const extra = voteSumByStop[s.id] ?? 0;
      const total = s.waitingDemand + extra;
      const demandLevel: BusStop['demandLevel'] =
        total >= s.demandThreshold ? 'Crowded' : total >= 30 ? 'Limited' : 'Low';
      return {
        ...s,
        waitingDemand: total,
        demandLevel,
      };
    });
  }, [baseStops, demandVotes]);

  const activeVotesForStop = useCallback(
    (stopId: string) => {
      const now = Date.now();
      return demandVotes
        .filter((v) => v.stopId === stopId && v.expiresAt > now)
        .reduce((acc, v) => acc + v.count, 0);
    },
    [demandVotes]
  );

  const stopsById = useMemo(() => {
    const map: Record<string, BusStop> = {};
    for (const s of stops) map[s.id] = s;
    return map;
  }, [stops]);

  const routesById = useMemo(() => {
    const map: Record<string, BusRoute> = {};
    for (const r of routes) map[r.id] = r;
    return map;
  }, [routes]);

  const weather = useMemo(
    () => buildWeatherFromMode(weatherMode, liveWeatherCache),
    [weatherMode, liveWeatherCache]
  );

  const setIndoorDemoBypass = useCallback((enabled: boolean) => {
    setIndoorDemoBypassState(enabled);
  }, []);

  // Persist shared state to localStorage
  useEffect(() => {
    try {
      const payload: PersistedData = {
        stops: baseStops,
        routes,
        buses,
        trafficDelays,
        weatherMode,
        dispatchRequests,
        demandVotes,
        indoorDemoBypass,
        auth,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [baseStops, routes, buses, trafficDelays, weatherMode, dispatchRequests, demandVotes, indoorDemoBypass, auth]);

  // Firebase Realtime Database multi-phone live subscriptions
  useEffect(() => {
    if (!cloudSyncEnabled) return;

    const markSynced = () =>
      setLastCloudSyncAt(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );

    // Subscribe to live 20-minute expiring votes across all phones
    const unsubVotes = subscribePath<
      Record<string, Record<string, { count: number; routePref: string; createdAt: number; expiresAt: number }>>
    >('votes', (val) => {
      if (!val) {
        setDemandVotes([]);
        markSynced();
        return;
      }
      const now = Date.now();
      const collected: DemandVoteRecord[] = [];
      Object.entries(val).forEach(([stopId, entries]) => {
        if (!entries || typeof entries !== 'object') return;
        Object.entries(entries).forEach(([voteId, item]) => {
          if (item && Number(item.expiresAt) > now) {
            collected.push({
              id: voteId,
              stopId,
              count: Number(item.count ?? 1),
              routePref: String(item.routePref ?? 'ANY'),
              createdAt: Number(item.createdAt ?? now),
              expiresAt: Number(item.expiresAt),
            });
          } else if (item && Number(item.expiresAt) <= now) {
            removeVote(stopId, voteId).catch(() => {});
          }
        });
      });
      setDemandVotes(collected);
      markSynced();
    });

    // Subscribe to live bus occupancy & Conductor live GPS positions
    const unsubBuses = subscribePath<Record<string, Partial<BusVehicle>>>('buses', (val) => {
      if (!val) return;
      setBuses((prev) =>
        prev.map((bus) => {
          const remote = val[bus.id];
          if (!remote) return bus;
          return {
            ...bus,
            currentPassengers:
              remote.currentPassengers !== undefined ? Number(remote.currentPassengers) : bus.currentPassengers,
            expectedAlighting:
              remote.expectedAlighting !== undefined ? Number(remote.expectedAlighting) : bus.expectedAlighting,
            capacity: remote.capacity !== undefined ? Number(remote.capacity) : bus.capacity,
            lat: remote.lat !== undefined ? Number(remote.lat) : bus.lat,
            lng: remote.lng !== undefined ? Number(remote.lng) : bus.lng,
            etaMinutes: remote.etaMinutes !== undefined ? Number(remote.etaMinutes) : bus.etaMinutes,
            status: (remote.status as BusVehicle['status']) ?? bus.status,
            liveGpsActive:
              remote.liveGpsActive !== undefined ? Boolean(remote.liveGpsActive) : bus.liveGpsActive,
            dispatchTargetStopId: remote.dispatchTargetStopId ?? bus.dispatchTargetStopId,
            lastUpdated: remote.lastUpdated ?? bus.lastUpdated,
          };
        })
      );
      markSynced();
    });

    // Subscribe to emergency dispatch requests & approvals
    const unsubDispatches = subscribePath<EmergencyDispatchRequest[]>('dispatches', (val) => {
      if (Array.isArray(val) && val.length > 0) {
        setDispatchRequests(val);
        markSynced();
      }
    });

    // Subscribe to weather mode override
    const unsubWeather = subscribePath<WeatherMode>('weatherMode', (val) => {
      if (val) {
        setWeatherModeState(val);
        markSynced();
      }
    });

    return () => {
      unsubVotes();
      unsubBuses();
      unsubDispatches();
      unsubWeather();
    };
  }, [cloudSyncEnabled]);

  const refreshLiveWeather = useCallback(async () => {
    setWeatherLoading(true);
    try {
      const live = await fetchLiveWeather(12.9716, 77.5946);
      setLiveWeatherCache({
        temperatureC: live.temperatureC,
        precipitationMm: live.rainMm,
        weatherCode: live.weatherCode,
        conditionLabel: live.conditionText,
        hazardActive: live.hazardActive,
        hazardType: live.hazardActive ? live.hazardLabel : null,
        lastUpdated: live.updatedAt,
      });
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshLiveWeather();
  }, [refreshLiveWeather]);

  // Live 2-second GPS simulation moving non-live-GPS buses smoothly along BMTC stop coordinates
  useEffect(() => {
    const interval = window.setInterval(() => {
      setBuses((prevBuses) =>
        prevBuses.map((bus) => {
          if (bus.status === 'standby' || bus.liveGpsActive) return bus;
          const route = routesById[bus.routeId];
          if (!route || route.stopIds.length < 2) return bus;

          let idx = bus.currentStopIndex;
          let dir = bus.direction;
          let prog = bus.segmentProgress + bus.speedFactor;

          if (prog >= 1) {
            prog = prog - 1;
            idx = idx + dir;
            if (idx >= route.stopIds.length - 1) {
              idx = route.stopIds.length - 1;
              dir = -1;
            } else if (idx <= 0) {
              idx = 0;
              dir = 1;
            }
          }

          const fromStopId = route.stopIds[idx];
          const nextIdx = Math.max(0, Math.min(route.stopIds.length - 1, idx + dir));
          const toStopId = route.stopIds[nextIdx];
          const fromStop = stopsById[fromStopId];
          const toStop = stopsById[toStopId];

          if (!fromStop || !toStop) return bus;

          const lat = fromStop.lat + (toStop.lat - fromStop.lat) * prog;
          const lng = fromStop.lng + (toStop.lng - fromStop.lng) * prog;

          let updatedEta = bus.etaMinutes;
          if (bus.status === 'dispatched' && bus.dispatchTargetStopId) {
            const target = stopsById[bus.dispatchTargetStopId];
            if (target) {
              const dist = haversineDistanceKm(lat, lng, target.lat, target.lng);
              updatedEta = Math.max(1, Math.round(dist * 3.2));
            }
          }

          return {
            ...bus,
            currentStopIndex: idx,
            direction: dir,
            segmentProgress: prog,
            lat,
            lng,
            etaMinutes: updatedEta,
            lastUpdated: new Date().toISOString(),
          };
        })
      );
    }, 2000);

    return () => window.clearInterval(interval);
  }, [routesById, stopsById]);

  // Auto-trigger emergency dispatch request when stop demand exceeds threshold & (upcoming bus full or weather hazard)
  useEffect(() => {
    setDispatchRequests((prev) => {
      const next = [...prev];
      let changed = false;

      for (const stop of stops) {
        if (stop.isDepot) continue;
        if (stop.waitingDemand < stop.demandThreshold) continue;

        const alreadyExists = next.some(
          (r) =>
            r.stopId === stop.id &&
            (r.stage === 'request_created' ||
              r.stage === 'officer_review' ||
              r.stage === 'bus_dispatched' ||
              r.stage === 'passengers_notified')
        );
        if (alreadyExists) continue;

        const servingBuses = buses.filter((b) => {
          const r = routesById[b.routeId];
          return b.status === 'active' && r?.stopIds.includes(stop.id);
        });
        const hasFullOrTightBus = servingBuses.some(
          (b) =>
            calculateAvailableCapacity(b.capacity, b.currentPassengers, b.expectedAlighting) <
            stop.waitingDemand
        );

        if (hasFullOrTightBus || weather.hazardActive) {
          const standby = buses.find((b) => b.status === 'standby') ?? buses[0];
          const depotName = stopsById[standby?.depotStopId ?? 'DEP01']?.name ?? 'Depot 7';
          const hazardText = weather.hazardActive
            ? `${weather.conditionLabel} hazard + ${stop.waitingDemand} waiting`
            : `High demand (${stop.waitingDemand} waiting) · bus capacity exceeded`;

          next.push({
            id: `disp-${stop.id}-${Date.now()}`,
            stopId: stop.id,
            stopName: stop.name,
            routeNumber: servingBuses[0]?.routeNumber ?? '12A',
            standbyBusId: standby?.id ?? 'BUS-24C',
            standbyBusCode: standby
              ? `${standby.busCode} (Bus ${standby.routeNumber})`
              : 'Bus 24C',
            hazardType: hazardText,
            priority: stop.waitingDemand >= 60 || weather.hazardActive ? 'Very high' : 'High',
            recommendedAction: `Dispatch ${standby ? `Bus ${standby.routeNumber}` : 'Bus 24C'} from ${depotName}`,
            approvalRole: 'Depot officer',
            stage: 'officer_review',
            etaMinutes: 6,
            createdAt: new Date().toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          });
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  }, [stops, buses, routesById, stopsById, weather.hazardActive, weather.conditionLabel]);

  const activeDispatchForStop = useCallback(
    (stopId: string) => {
      return dispatchRequests.find((r) => r.stopId === stopId);
    },
    [dispatchRequests]
  );

  const submitPassengerDemand = useCallback(
    (stopId: string, destinationStopId: string, groupSize: number, preferredRoute: string) => {
      const now = Date.now();
      const vote: DemandVoteRecord = {
        id: `vote-${now}-${Math.random().toString(36).slice(2, 7)}`,
        stopId,
        count: groupSize,
        routePref: preferredRoute,
        createdAt: now,
        expiresAt: now + VOTE_TTL_MS,
      };

      setDemandVotes((prev) => [...prev, vote]);
      if (cloudSyncEnabled) {
        pushDemandVote(stopId, groupSize, preferredRoute).catch(() => {});
      }

      setPassengerQuery({
        currentStopId: stopId,
        destinationStopId,
        waitingGroupSize: groupSize,
        preferredRoute,
        submitted: true,
        submittedAt: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });

      const stopName = stopsById[stopId]?.name ?? 'Selected stop';
      pushToast(
        'Demand vote recorded (20-min TTL)',
        `+${groupSize} waiting added at ${stopName}. Voting ≠ a seat.`,
        'cyan'
      );
    },
    [stopsById, pushToast, cloudSyncEnabled]
  );

  const setWeatherMode = useCallback(
    (mode: WeatherMode) => {
      setWeatherModeState(mode);
      if (cloudSyncEnabled) {
        writePath('weatherMode', mode).catch(() => {});
      }
      if (mode === 'live') {
        refreshLiveWeather();
        pushToast('Weather mode: Live API', 'Synced live Bengaluru Open-Meteo conditions.', 'cyan');
      } else if (mode === 'heavy_rain') {
        pushToast(
          'Heavy rain hazard active',
          'Emergency dispatch thresholds elevated across Bengaluru.',
          'amber'
        );
      } else if (mode === 'extreme_heat') {
        pushToast(
          'Extreme heat hazard (>39°C)',
          'Priority cooling fleet alerts activated.',
          'amber'
        );
      } else {
        pushToast('Weather override: Clear', 'Normal weather parameters restored.', 'emerald');
      }
    },
    [refreshLiveWeather, pushToast, cloudSyncEnabled]
  );

  const updateBusOccupancy = useCallback(
    (
      busId: string,
      updates: Partial<Pick<BusVehicle, 'currentPassengers' | 'expectedAlighting' | 'capacity'>>
    ) => {
      setBuses((prev) =>
        prev.map((b) => {
          if (b.id !== busId) return b;
          const capacity = Math.max(10, updates.capacity ?? b.capacity);
          const currentPassengers = Math.max(
            0,
            Math.min(capacity, updates.currentPassengers ?? b.currentPassengers)
          );
          const expectedAlighting = Math.max(
            0,
            Math.min(currentPassengers, updates.expectedAlighting ?? b.expectedAlighting)
          );
          const updatedAt = new Date().toISOString();
          if (cloudSyncEnabled) {
            updatePath(`buses/${busId}`, {
              capacity,
              currentPassengers,
              expectedAlighting,
              lastUpdated: updatedAt,
            }).catch(() => {});
          }
          return {
            ...b,
            capacity,
            currentPassengers,
            expectedAlighting,
            lastUpdated: updatedAt,
          };
        })
      );
    },
    [cloudSyncEnabled]
  );

  const updateBusLiveGps = useCallback(
    (busId: string, lat: number, lng: number, active: boolean) => {
      const updatedAt = new Date().toISOString();
      setBuses((prev) =>
        prev.map((b) => {
          if (b.id !== busId) return b;
          const route = routesById[b.routeId];
          const nextStopId =
            b.dispatchTargetStopId ?? route?.stopIds[Math.min(route.stopIds.length - 1, b.currentStopIndex + 1)];
          const nextStop = nextStopId ? stopsById[nextStopId] : undefined;
          const etaMinutes = nextStop
            ? Math.max(1, Math.round(haversineDistanceKm(lat, lng, nextStop.lat, nextStop.lng) * 3.1))
            : b.etaMinutes;

          if (cloudSyncEnabled) {
            updatePath(`buses/${busId}`, {
              lat,
              lng,
              liveGpsActive: active,
              etaMinutes,
              lastUpdated: updatedAt,
            }).catch(() => {});
          }

          return {
            ...b,
            lat,
            lng,
            liveGpsActive: active,
            etaMinutes,
            lastUpdated: updatedAt,
          };
        })
      );
    },
    [routesById, stopsById, cloudSyncEnabled]
  );

  const approveEmergencyDispatch = useCallback(
    (requestId: string) => {
      const targetReq = dispatchRequests.find((r) => r.id === requestId);
      if (!targetReq) return;

      const officerLabel = auth.officerEmail ?? 'Depot Officer';
      const approvedAt = new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const nextDispatches = dispatchRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              stage: 'passengers_notified' as const,
              approvedBy: officerLabel,
              approvedAt,
            }
          : r
      );
      setDispatchRequests(nextDispatches);

      if (cloudSyncEnabled) {
        writePath('dispatches', nextDispatches).catch(() => {});
      }

      setBuses((prev) =>
        prev.map((b) => {
          if (b.id !== targetReq.standbyBusId) return b;
          const depot = stopsById[b.depotStopId ?? 'DEP01'] ?? stopsById['DEP01'];
          const lat = depot?.lat ?? b.lat;
          const lng = depot?.lng ?? b.lng;
          const etaMinutes = targetReq.etaMinutes || 6;
          const lastUpdated = new Date().toISOString();

          if (cloudSyncEnabled) {
            updatePath(`buses/${b.id}`, {
              status: 'dispatched',
              dispatchTargetStopId: targetReq.stopId,
              lat,
              lng,
              etaMinutes,
              currentPassengers: 0,
              expectedAlighting: 0,
              lastUpdated,
            }).catch(() => {});
          }

          return {
            ...b,
            status: 'dispatched',
            dispatchTargetStopId: targetReq.stopId,
            currentStopIndex: 0,
            segmentProgress: 0.08,
            direction: 1,
            lat,
            lng,
            etaMinutes,
            currentPassengers: 0,
            expectedAlighting: 0,
            lastUpdated,
          };
        })
      );

      pushToast(
        `Emergency Bus ${targetReq.standbyBusCode.includes('24C') ? '24C' : targetReq.routeNumber} Dispatched`,
        `En route to ${targetReq.stopName} (ETA ${targetReq.etaMinutes} min). Passengers notified.`,
        'emerald'
      );
    },
    [dispatchRequests, auth.officerEmail, stopsById, pushToast, cloudSyncEnabled]
  );

  const advanceDispatchStage = useCallback(
    (requestId: string) => {
      const order: EmergencyDispatchRequest['stage'][] = [
        'request_created',
        'officer_review',
        'bus_dispatched',
        'passengers_notified',
      ];
      const req = dispatchRequests.find((r) => r.id === requestId);
      if (!req) return;
      const idx = order.indexOf(req.stage);
      const nextStage = order[Math.min(order.length - 1, idx + 1)];
      if (nextStage === 'bus_dispatched' || nextStage === 'passengers_notified') {
        approveEmergencyDispatch(requestId);
        return;
      }
      const nextDispatches = dispatchRequests.map((r) =>
        r.id === requestId ? { ...r, stage: nextStage } : r
      );
      setDispatchRequests(nextDispatches);
      if (cloudSyncEnabled) {
        writePath('dispatches', nextDispatches).catch(() => {});
      }
    },
    [dispatchRequests, approveEmergencyDispatch, cloudSyncEnabled]
  );

  const createManualDispatchRequest = useCallback(
    (stopId: string) => {
      const stop = stopsById[stopId];
      if (!stop) return;
      const standby = buses.find((b) => b.status === 'standby') ?? buses.find((b) => b.id === 'BUS-24C');
      const depotName = stopsById[standby?.depotStopId ?? 'DEP01']?.name ?? 'Depot 7';
      const req: EmergencyDispatchRequest = {
        id: `disp-manual-${Date.now()}`,
        stopId: stop.id,
        stopName: stop.name,
        routeNumber: '24C',
        standbyBusId: standby?.id ?? 'BUS-24C',
        standbyBusCode: standby ? `${standby.busCode} (Bus ${standby.routeNumber})` : 'Bus 24C',
        hazardType: weather.hazardActive
          ? `${weather.conditionLabel} · Manual officer trigger`
          : `Demand surge (${stop.waitingDemand} waiting)`,
        priority: 'Very high',
        recommendedAction: `Dispatch Bus 24C from ${depotName} to ${stop.name}`,
        approvalRole: 'Depot officer',
        stage: 'officer_review',
        etaMinutes: 6,
        createdAt: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      const next = [req, ...dispatchRequests.filter((p) => p.stopId !== stop.id)];
      setDispatchRequests(next);
      if (cloudSyncEnabled) {
        writePath('dispatches', next).catch(() => {});
      }
      pushToast('Dispatch request created', `Queued emergency review for ${stop.name}.`, 'amber');
    },
    [stopsById, buses, weather.hazardActive, weather.conditionLabel, pushToast, dispatchRequests, cloudSyncEnabled]
  );

  const applyDemoPreset = useCallback(
    (preset: DemoPresetId) => {
      if (preset === 'reset_default') {
        setBaseStops(BENGALURU_STOPS);
        setRoutes(BENGALURU_ROUTES);
        setBuses(INITIAL_BUSES);
        setTrafficDelays(INITIAL_TRAFFIC_DELAYS);
        setWeatherModeState('live');
        setDemandVotes([]);
        const initialDispatches = createInitialDispatchRequests();
        setDispatchRequests(initialDispatches);
        setPassengerQuery({
          currentStopId: 'STP001',
          destinationStopId: 'STP002',
          waitingGroupSize: 2,
          preferredRoute: 'ANY',
          submitted: false,
        });
        if (cloudSyncEnabled) {
          writePath('votes', null).catch(() => {});
          writePath('dispatches', initialDispatches).catch(() => {});
          writePath('weatherMode', 'live').catch(() => {});
        }
        pushToast('Simulation reset', 'Restored default Bengaluru BMTC network state.', 'cyan');
        return;
      }

      if (preset === 'kr_market_rain') {
        setWeatherModeState('heavy_rain');
        setBaseStops((prev) =>
          prev.map((s) =>
            s.id === 'STP001' ? { ...s, waitingDemand: 74, demandLevel: 'Crowded' } : s
          )
        );
        setBuses((prev) =>
          prev.map((b) => {
            if (b.id === 'BUS-12A-01') {
              return { ...b, currentPassengers: 50, expectedAlighting: 0, etaMinutes: 4 };
            }
            if (b.id === 'BUS-15B-01') {
              return { ...b, currentPassengers: 25, expectedAlighting: 0, etaMinutes: 9 };
            }
            if (b.id === 'BUS-24C') {
              const dep = stopsById['DEP01'];
              return {
                ...b,
                status: 'standby',
                dispatchTargetStopId: 'STP001',
                lat: dep?.lat ?? 12.961,
                lng: dep?.lng ?? 77.568,
                currentStopIndex: 0,
                segmentProgress: 0,
                etaMinutes: 6,
              };
            }
            return b;
          })
        );
        const rainDispatches: EmergencyDispatchRequest[] = [
          {
            id: `disp-krm-rain-${Date.now()}`,
            stopId: 'STP001',
            stopName: 'KR Market',
            routeNumber: '12A',
            standbyBusId: 'BUS-24C',
            standbyBusCode: 'KA-57-F-2409 (Bus 24C)',
            hazardType: 'Heavy rain · 74 waiting · Route 12A Full (50/50)',
            priority: 'Very high',
            recommendedAction: 'Dispatch Bus 24C from Depot 7 - Subhashnagar',
            approvalRole: 'Depot officer',
            stage: 'officer_review',
            etaMinutes: 6,
            createdAt: new Date().toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
          ...dispatchRequests.filter((r) => r.stopId !== 'STP001'),
        ];
        setDispatchRequests(rainDispatches);
        if (cloudSyncEnabled) {
          writePath('weatherMode', 'heavy_rain').catch(() => {});
          writePath('dispatches', rainDispatches).catch(() => {});
        }
        setPassengerQuery({
          currentStopId: 'STP001',
          destinationStopId: 'STP002',
          waitingGroupSize: 2,
          preferredRoute: 'ANY',
          submitted: true,
          submittedAt: new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        });
        pushToast(
          'Preset loaded: KR Market Rain Surge',
          'Heavy rain active, Bus 12A Full (0 seats), 74 waiting at KR Market.',
          'red'
        );
        return;
      }

      if (preset === 'silk_board_rush') {
        setWeatherModeState('clear');
        setBaseStops((prev) =>
          prev.map((s) =>
            s.id === 'STP017'
              ? { ...s, waitingDemand: 82, demandLevel: 'Crowded' }
              : s.id === 'STP018'
              ? { ...s, waitingDemand: 46, demandLevel: 'Limited' }
              : s
          )
        );
        setBuses((prev) =>
          prev.map((b) => {
            if (b.id === 'BUS-500D-01') {
              return { ...b, currentPassengers: 52, expectedAlighting: 0, etaMinutes: 3 };
            }
            if (b.id === 'BUS-201-01') {
              return { ...b, currentPassengers: 18, expectedAlighting: 4, etaMinutes: 7 };
            }
            if (b.id === 'BUS-24C') {
              const dep = stopsById['DEP01'];
              return {
                ...b,
                status: 'standby',
                dispatchTargetStopId: 'STP017',
                lat: dep?.lat ?? 12.961,
                lng: dep?.lng ?? 77.568,
                etaMinutes: 8,
              };
            }
            return b;
          })
        );
        const silkDispatches: EmergencyDispatchRequest[] = [
          {
            id: `disp-slk-rush-${Date.now()}`,
            stopId: 'STP017',
            stopName: 'Silk Board Junction',
            routeNumber: '500D',
            standbyBusId: 'BUS-24C',
            standbyBusCode: 'KA-57-F-2409 (Bus 24C)',
            hazardType: 'ORR Peak Rush · 82 waiting · Route 500D Full',
            priority: 'Very high',
            recommendedAction: 'Dispatch Bus 24C to Silk Board Junction',
            approvalRole: 'Depot officer',
            stage: 'officer_review',
            etaMinutes: 8,
            createdAt: new Date().toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
          ...dispatchRequests.filter((r) => r.stopId !== 'STP017'),
        ];
        setDispatchRequests(silkDispatches);
        if (cloudSyncEnabled) {
          writePath('weatherMode', 'clear').catch(() => {});
          writePath('dispatches', silkDispatches).catch(() => {});
        }
        setPassengerQuery({
          currentStopId: 'STP017',
          destinationStopId: 'STP007',
          waitingGroupSize: 2,
          preferredRoute: 'ANY',
          submitted: true,
          submittedAt: new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        });
        pushToast(
          'Preset loaded: Silk Board Peak Rush',
          'ORR bottleneck active, Bus 500D Full, 82 waiting at Silk Board.',
          'amber'
        );
      }
    },
    [pushToast, stopsById, cloudSyncEnabled, dispatchRequests]
  );

  const addCustomBus = useCallback(
    (payload: {
      busCode: string;
      routeNumber: string;
      routeName?: string;
      originStopId: string;
      destinationStopId: string;
      capacity: number;
      currentPassengers: number;
      expectedAlighting: number;
    }) => {
      const origin = stopsById[payload.originStopId] ?? stops[0];
      const dest = stopsById[payload.destinationStopId] ?? stops[1];
      const routeId = payload.routeNumber.trim().toUpperCase();

      const existingRoute = routes.find(
        (r) => r.routeNumber.toLowerCase() === routeId.toLowerCase()
      );

      let finalRouteId = existingRoute?.id ?? routeId;
      if (!existingRoute) {
        const newRoute: BusRoute = {
          id: routeId,
          routeNumber: routeId,
          name: payload.routeName?.trim() || `${origin.name} — ${dest.name}`,
          busType: 'Ordinary',
          origin: origin.name,
          destination: dest.name,
          stopIds: [origin.id, dest.id],
          color: '#38BDF8',
          frequencyMin: 12,
        };
        setRoutes((prev) => [...prev, newRoute]);
        finalRouteId = newRoute.id;
      }

      const newBus: BusVehicle = {
        id: `BUS-CUSTOM-${Date.now()}`,
        busCode: payload.busCode.trim().toUpperCase(),
        routeNumber: routeId,
        routeId: finalRouteId,
        capacity: payload.capacity,
        currentPassengers: Math.min(payload.capacity, payload.currentPassengers),
        expectedAlighting: Math.min(payload.currentPassengers, payload.expectedAlighting),
        currentStopIndex: 0,
        segmentProgress: 0.2,
        direction: 1,
        lat: origin.lat,
        lng: origin.lng,
        etaMinutes: 7,
        status: 'active',
        speedFactor: 0.08,
        lastUpdated: new Date().toISOString(),
      };

      setBuses((prev) => [newBus, ...prev]);
      pushToast(
        `BMTC Bus ${newBus.routeNumber} added`,
        `${newBus.busCode} deployed on ${origin.name} → ${dest.name}.`,
        'emerald'
      );
    },
    [stopsById, stops, routes, pushToast]
  );

  const importCustomDataset = useCallback(
    (rawText: string, format: 'json' | 'csv'): { ok: boolean; message: string } => {
      try {
        let addedStops = 0;
        let addedBuses = 0;

        if (format === 'json') {
          const parsed = JSON.parse(rawText);
          if (Array.isArray(parsed.stops)) {
            const validStops: BusStop[] = parsed.stops
              .filter(
                (s: Record<string, unknown>) =>
                  s.name && typeof s.lat === 'number' && typeof s.lng === 'number'
              )
              .map((s: Record<string, unknown>, i: number) => {
                const demand = Number(s.waiting_demand ?? s.waitingDemand ?? 12);
                const level =
                  (s.demand_level as BusStop['demandLevel']) ??
                  (demand >= 50 ? 'Crowded' : demand >= 28 ? 'Limited' : 'Low');
                return {
                  id: String(s.id || `STP-C${Date.now()}-${i}`),
                  name: String(s.name),
                  code: String(s.id || s.code || `BMTC-C${i + 1}`),
                  area: String(s.area || 'Bengaluru'),
                  zone: String(s.zone || 'Central'),
                  lat: Number(s.lat),
                  lng: Number(s.lng),
                  waitingDemand: demand,
                  demandThreshold: Number(s.demandThreshold ?? 50),
                  demandLevel: level,
                };
              });
            if (validStops.length > 0) {
              setBaseStops((prev) => [...prev, ...validStops]);
              addedStops = validStops.length;
            }
          }
          const busInput = Array.isArray(parsed.active_buses)
            ? parsed.active_buses
            : Array.isArray(parsed.buses)
            ? parsed.buses
            : [];
          if (busInput.length > 0) {
            const validBuses: BusVehicle[] = busInput
              .filter(
                (b: Record<string, unknown>) =>
                  (b.route_id || b.routeNumber) && (b.bus_code || b.busCode)
              )
              .map((b: Record<string, unknown>, i: number) => {
                const rId = String(b.route_id ?? b.routeNumber);
                return {
                  id: String(b.id || `BUS-C-${Date.now()}-${i}`),
                  busCode: String(b.bus_code ?? b.busCode),
                  routeNumber: rId,
                  routeId: routesById[rId] ? rId : routes[0].id,
                  capacity: Number(b.capacity ?? 50),
                  currentPassengers: Number(b.current_passengers ?? b.currentPassengers ?? 25),
                  expectedAlighting: Number(b.expected_alighting ?? b.expectedAlighting ?? 4),
                  currentStopIndex: Number(b.current_stop_index ?? 0),
                  segmentProgress: Number(b.segment_progress ?? 0.25),
                  direction: 1,
                  lat: Number(b.lat ?? 12.9716),
                  lng: Number(b.lng ?? 77.5946),
                  etaMinutes: Number(b.eta_minutes ?? b.etaMinutes ?? 8),
                  status: 'active',
                  speedFactor: 0.08,
                  lastUpdated: new Date().toISOString(),
                };
              });
            if (validBuses.length > 0) {
              setBuses((prev) => [...validBuses, ...prev]);
              addedBuses = validBuses.length;
            }
          }
        } else {
          const lines = rawText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l && !l.toLowerCase().startsWith('type,'));
          const newStops: BusStop[] = [];
          const newBuses: BusVehicle[] = [];

          lines.forEach((line, idx) => {
            const cols = line.split(',').map((c) => c.trim());
            if (cols[0]?.toLowerCase() === 'stop' && cols.length >= 5) {
              const demand = Number(cols[5]) || 15;
              newStops.push({
                id: `STP-CSV-${Date.now()}-${idx}`,
                name: cols[1],
                code: `BMTC-CSV${idx + 1}`,
                area: cols[2] || 'Bengaluru',
                zone: 'Central',
                lat: Number(cols[3]) || 12.9716,
                lng: Number(cols[4]) || 77.5946,
                waitingDemand: demand,
                demandThreshold: 50,
                demandLevel: demand >= 50 ? 'Crowded' : demand >= 28 ? 'Limited' : 'Low',
              });
            } else if (cols[0]?.toLowerCase() === 'bus' && cols.length >= 5) {
              newBuses.push({
                id: `BUS-CSV-${Date.now()}-${idx}`,
                busCode: cols[1],
                routeNumber: cols[2],
                routeId: routesById[cols[2]] ? cols[2] : routes[0].id,
                capacity: Number(cols[3]) || 50,
                currentPassengers: Number(cols[4]) || 20,
                expectedAlighting: Number(cols[5]) || 4,
                currentStopIndex: 0,
                segmentProgress: 0.3,
                direction: 1,
                lat: 12.9716,
                lng: 77.5946,
                etaMinutes: 8,
                status: 'active',
                speedFactor: 0.08,
                lastUpdated: new Date().toISOString(),
              });
            }
          });

          if (newStops.length > 0) {
            setBaseStops((prev) => [...prev, ...newStops]);
            addedStops = newStops.length;
          }
          if (newBuses.length > 0) {
            setBuses((prev) => [...newBuses, ...prev]);
            addedBuses = newBuses.length;
          }
        }

        if (addedStops === 0 && addedBuses === 0) {
          return {
            ok: false,
            message: 'No valid stops or buses matched the expected schema.',
          };
        }

        pushToast(
          'BMTC dataset imported',
          `Loaded ${addedStops} stop(s) and ${addedBuses} bus(es) into live state.`,
          'emerald'
        );
        return {
          ok: true,
          message: `Imported ${addedStops} stop(s) and ${addedBuses} bus(es).`,
        };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Invalid dataset format.',
        };
      }
    },
    [routes, routesById, pushToast]
  );

  const loginDepotOfficer = useCallback(
    (email: string, pin?: string): { ok: boolean; error?: string } => {
      const normalized = email.trim().toLowerCase();
      if (!normalized || !normalized.includes('@')) {
        return { ok: false, error: 'Please enter a valid official Gmail address.' };
      }
      const allowed = auth.authorizedEmails.map((e) => e.toLowerCase());
      if (!allowed.includes(normalized)) {
        return {
          ok: false,
          error:
            'Access Denied — Unauthorized Email ID. Only registered BMTC Depot official Gmail IDs may enter.',
        };
      }
      if (pin !== undefined && pin.trim() !== '' && pin.trim() !== auth.setupPin) {
        return {
          ok: false,
          error: 'Invalid Officer PIN. Verify your Officer PIN or sign in via Google.',
        };
      }
      setAuth((prev) => ({
        ...prev,
        isAuthenticated: true,
        officerEmail: normalized,
      }));
      pushToast('Depot Officer Verified', `Signed in as ${normalized}`, 'emerald');
      return { ok: true };
    },
    [auth.authorizedEmails, auth.setupPin, pushToast]
  );

  const loginDepotWithGoogle = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const user = await signInWithGoogleDepot();
      const email = user?.email?.trim().toLowerCase();
      if (!email) {
        return { ok: false, error: 'Google sign-in did not return an email address.' };
      }
      const allowed = auth.authorizedEmails.map((e) => e.toLowerCase());
      if (!allowed.includes(email)) {
        await signOutDepot().catch(() => {});
        return {
          ok: false,
          error: `Access Denied — ${email} is not on the authorized BMTC official Gmail list.`,
        };
      }
      setAuth((prev) => ({
        ...prev,
        isAuthenticated: true,
        officerEmail: email,
      }));
      pushToast('Google Sign-In Verified', `Depot access granted to ${email}`, 'emerald');
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Google Sign-In unavailable. Use Officer PIN fallback or configure Firebase Auth.',
      };
    }
  }, [auth.authorizedEmails, pushToast]);

  const logoutDepotOfficer = useCallback(() => {
    signOutDepot().catch(() => {});
    setAuth((prev) => ({
      ...prev,
      isAuthenticated: false,
      officerEmail: null,
    }));
    pushToast('Signed out', 'Depot Control Dashboard session closed.', 'cyan');
  }, [pushToast]);

  const verifySetupPin = useCallback(
    (pin: string) => {
      return pin.trim() === auth.setupPin;
    },
    [auth.setupPin]
  );

  const verifyConductorPin = useCallback(
    (pin: string) => {
      return pin.trim() === auth.conductorPin;
    },
    [auth.conductorPin]
  );

  const updateConductorPin = useCallback(
    (newPin: string): { ok: boolean; error?: string } => {
      const clean = newPin.trim();
      if (!/^\d{4,8}$/.test(clean)) {
        return { ok: false, error: 'Conductor PIN must be 4 to 8 digits.' };
      }
      setAuth((prev) => ({ ...prev, conductorPin: clean }));
      pushToast('Conductor PIN updated', 'New Conductor PIN saved.', 'emerald');
      return { ok: true };
    },
    [pushToast]
  );

  const validateGmail = (email: string) => {
    const clean = email.trim().toLowerCase();
    return /^[a-z0-9._%+-]+@gmail\.com$/.test(clean);
  };

  const addAuthorizedEmail = useCallback(
    (email: string): { ok: boolean; error?: string } => {
      const clean = email.trim().toLowerCase();
      if (!validateGmail(clean)) {
        return { ok: false, error: 'Enter a valid @gmail.com address.' };
      }
      if (auth.authorizedEmails.some((e) => e.toLowerCase() === clean)) {
        return { ok: false, error: 'This Gmail ID is already authorized.' };
      }
      setAuth((prev) => ({
        ...prev,
        authorizedEmails: [...prev.authorizedEmails, clean],
      }));
      pushToast('Official Gmail added', `${clean} can now access Depot Control.`, 'emerald');
      return { ok: true };
    },
    [auth.authorizedEmails, pushToast]
  );

  const updateAuthorizedEmail = useCallback(
    (oldEmail: string, newEmail: string): { ok: boolean; error?: string } => {
      const clean = newEmail.trim().toLowerCase();
      if (!validateGmail(clean)) {
        return { ok: false, error: 'Enter a valid @gmail.com address.' };
      }
      setAuth((prev) => ({
        ...prev,
        authorizedEmails: prev.authorizedEmails.map((e) =>
          e.toLowerCase() === oldEmail.toLowerCase() ? clean : e
        ),
        officerEmail:
          prev.officerEmail?.toLowerCase() === oldEmail.toLowerCase() ? clean : prev.officerEmail,
      }));
      pushToast('Official Gmail updated', `Replaced ${oldEmail} with ${clean}.`, 'cyan');
      return { ok: true };
    },
    [pushToast]
  );

  const removeAuthorizedEmail = useCallback(
    (email: string): { ok: boolean; error?: string } => {
      if (auth.authorizedEmails.length <= 1) {
        return { ok: false, error: 'At least one official Gmail ID must remain active.' };
      }
      setAuth((prev) => ({
        ...prev,
        authorizedEmails: prev.authorizedEmails.filter(
          (e) => e.toLowerCase() !== email.toLowerCase()
        ),
      }));
      pushToast('Official Gmail removed', `Revoked Depot access for ${email}.`, 'amber');
      return { ok: true };
    },
    [auth.authorizedEmails.length, pushToast]
  );

  const updateSetupPin = useCallback(
    (newPin: string): { ok: boolean; error?: string } => {
      const clean = newPin.trim();
      if (!/^\d{4,8}$/.test(clean)) {
        return { ok: false, error: 'Setup PIN must be 4 to 8 digits.' };
      }
      setAuth((prev) => ({ ...prev, setupPin: clean }));
      pushToast('Officer PIN updated', 'New Officer Setup PIN saved.', 'emerald');
      return { ok: true };
    },
    [pushToast]
  );

  const value: TransitContextValue = {
    stops,
    stopsById,
    routes,
    routesById,
    buses,
    trafficDelays,
    weather,
    weatherLoading,
    dispatchRequests,
    activeDispatchForStop,
    demandVotes,
    activeVotesForStop,
    passengerQuery,
    setPassengerQuery,
    userGpsLocation,
    setUserGpsLocation,
    indoorDemoBypass,
    setIndoorDemoBypass,
    cloudSyncEnabled,
    lastCloudSyncAt,
    toasts,
    pushToast,
    dismissToast,
    submitPassengerDemand,
    setWeatherMode,
    refreshLiveWeather,
    updateBusOccupancy,
    updateBusLiveGps,
    approveEmergencyDispatch,
    advanceDispatchStage,
    createManualDispatchRequest,
    applyDemoPreset,
    addCustomBus,
    importCustomDataset,
    auth,
    loginDepotOfficer,
    loginDepotWithGoogle,
    logoutDepotOfficer,
    verifySetupPin,
    verifyConductorPin,
    updateConductorPin,
    addAuthorizedEmail,
    updateAuthorizedEmail,
    removeAuthorizedEmail,
    updateSetupPin,
  };

  return <TransitContext.Provider value={value}>{children}</TransitContext.Provider>;
};

export function useTransit() {
  const ctx = useContext(TransitContext);
  if (!ctx) throw new Error('useTransit must be used within TransitProvider');
  return ctx;
}
