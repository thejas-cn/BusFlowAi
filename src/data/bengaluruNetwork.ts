import rawDataset from './bmtc_bengaluru_busflowai_data.json';
import {
  BusRoute,
  BusStop,
  BusVehicle,
  StopDemandLevel,
  TrafficDelaySegment,
} from '../types/transit';

const ROUTE_COLORS = [
  '#00D2C6',
  '#10B981',
  '#F59E0B',
  '#38BDF8',
  '#22D3EE',
  '#34D399',
  '#60A5FA',
  '#A78BFA',
  '#F472B6',
  '#2DD4BF',
  '#FB923C',
  '#818CF8',
];

const passengerStops: BusStop[] = rawDataset.stops.map((s) => ({
  id: s.id,
  name: s.name,
  code: s.id,
  area: s.area,
  zone: s.zone,
  lat: s.lat,
  lng: s.lng,
  waitingDemand: s.waiting_demand,
  demandThreshold: 50,
  demandLevel: s.demand_level as StopDemandLevel,
  isDepot: false,
}));

const depotStops: BusStop[] = rawDataset.depots.map((d) => ({
  id: d.id,
  name: d.name,
  code: d.id,
  area: 'BMTC Depot',
  zone: 'Depot',
  lat: d.lat,
  lng: d.lng,
  waitingDemand: 0,
  demandThreshold: 999,
  demandLevel: 'Low',
  isDepot: true,
  standbyBuses: d.standby_buses,
  officerEmail: d.officer_email,
}));

export const BENGALURU_STOPS: BusStop[] = [...passengerStops, ...depotStops];

const stopMap: Record<string, BusStop> = {};
for (const s of BENGALURU_STOPS) stopMap[s.id] = s;

export const BENGALURU_ROUTES: BusRoute[] = rawDataset.routes.map((r, idx) => {
  const firstStop = stopMap[r.stops[0]];
  const lastStop = stopMap[r.stops[r.stops.length - 1]];
  return {
    id: r.route_id,
    routeNumber: r.route_id,
    name: r.name,
    busType: r.bus_type,
    origin: firstStop?.name ?? r.stops[0],
    destination: lastStop?.name ?? r.stops[r.stops.length - 1],
    stopIds: r.stops,
    color: r.route_id === '24C' ? '#F59E0B' : ROUTE_COLORS[idx % ROUTE_COLORS.length],
    frequencyMin: r.frequency_min,
  };
});

const routeMap: Record<string, BusRoute> = {};
for (const r of BENGALURU_ROUTES) routeMap[r.id] = r;

export const INITIAL_BUSES: BusVehicle[] = rawDataset.active_buses.map((b) => {
  const route = routeMap[b.route_id];
  const stopIds = route?.stopIds ?? [];
  const idx = Math.max(0, Math.min(stopIds.length - 2, b.current_stop_index ?? 0));
  const fromStop = stopMap[stopIds[idx]];
  const toStop = stopMap[stopIds[idx + 1]] ?? fromStop;
  const depot = stopMap[b.depot_id];
  const progress = b.segment_progress ?? 0.3;

  let lat = depot?.lat ?? 12.9634;
  let lng = depot?.lng ?? 77.5772;
  if (b.status !== 'standby' && fromStop && toStop) {
    lat = fromStop.lat + (toStop.lat - fromStop.lat) * progress;
    lng = fromStop.lng + (toStop.lng - fromStop.lng) * progress;
  }

  return {
    id: b.id,
    busCode: b.bus_code,
    routeNumber: b.route_id,
    routeId: b.route_id,
    capacity: b.capacity,
    currentPassengers: b.current_passengers,
    expectedAlighting: b.expected_alighting,
    currentStopIndex: idx,
    segmentProgress: progress,
    direction: 1,
    lat,
    lng,
    etaMinutes: b.eta_minutes,
    status: b.status as BusVehicle['status'],
    depotStopId: b.depot_id,
    dispatchTargetStopId: b.dispatch_target_stop_id,
    speedFactor: b.route_id === '24C' ? 0.14 : 0.08,
    lastUpdated: new Date().toISOString(),
  };
});

export const INITIAL_TRAFFIC_DELAYS: TrafficDelaySegment[] = [
  {
    id: 'delay-krm-nc',
    routeCode: '12A / 15B / 365J',
    fromStopId: 'STP003',
    toStopId: 'STP002',
    delayMinutes: 4,
    reason: 'Minerva Circle & Lalbagh West Gate signal congestion',
    severity: 'moderate',
    lat: 12.9532,
    lng: 77.5737,
  },
  {
    id: 'delay-silk-board',
    routeCode: '500D / V-500CA',
    fromStopId: 'STP024',
    toStopId: 'STP017',
    delayMinutes: 8,
    reason: 'Outer Ring Road bottleneck approaching Silk Board Junction',
    severity: 'severe',
    lat: 12.92,
    lng: 77.6363,
  },
  {
    id: 'delay-tin-factory',
    routeCode: '500D / 500K',
    fromStopId: 'STP033',
    toStopId: 'STP027',
    delayMinutes: 6,
    reason: 'KR Puram / Tin Factory flyover merge slowdown',
    severity: 'moderate',
    lat: 12.976,
    lng: 77.685,
  },
];

export const DEFAULT_OFFICIAL_GMAILS = rawDataset.meta.default_depot_access.authorized_emails;
export const DEFAULT_SETUP_PIN = rawDataset.meta.default_depot_access.admin_setup_pin;
export const DATASET_META = rawDataset.meta;
