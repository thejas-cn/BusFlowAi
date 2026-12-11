export type CrowdLevel = 'Low' | 'Moderate' | 'Limited' | 'Full';
export type StopDemandLevel = 'Crowded' | 'Limited' | 'Low';

export interface BusStop {
  id: string;
  name: string;
  code: string;
  area: string;
  zone: string;
  lat: number;
  lng: number;
  waitingDemand: number;
  demandThreshold: number;
  demandLevel: StopDemandLevel;
  isDepot?: boolean;
  standbyBuses?: string[];
  officerEmail?: string;
}

export interface BusRoute {
  id: string;
  routeNumber: string;
  name: string;
  busType: string;
  origin: string;
  destination: string;
  stopIds: string[];
  color: string;
  frequencyMin: number;
}

export interface BusVehicle {
  id: string;
  busCode: string;
  routeNumber: string;
  routeId: string;
  capacity: number;
  currentPassengers: number;
  expectedAlighting: number;
  currentStopIndex: number;
  segmentProgress: number; // 0 to 1 between currentStopIndex and next
  direction: 1 | -1;
  lat: number;
  lng: number;
  etaMinutes: number;
  status: 'active' | 'standby' | 'dispatched';
  depotStopId?: string;
  dispatchTargetStopId?: string;
  speedFactor: number;
  liveGpsActive?: boolean;
  lastUpdated: string;
}

export interface DemandVoteRecord {
  id: string;
  stopId: string;
  count: number;
  routePref: string;
  createdAt: number;
  expiresAt: number;
}

export interface TrafficDelaySegment {
  id: string;
  routeCode: string;
  fromStopId: string;
  toStopId: string;
  delayMinutes: number;
  reason: string;
  severity: 'moderate' | 'severe';
  lat: number;
  lng: number;
}

export type WeatherMode = 'live' | 'heavy_rain' | 'extreme_heat' | 'clear';

export interface WeatherState {
  mode: WeatherMode;
  temperatureC: number;
  precipitationMm: number;
  weatherCode: number;
  conditionLabel: string;
  hazardActive: boolean;
  hazardType: string | null;
  source: 'open-meteo' | 'demo-override';
  lastUpdated: string;
}

export type DispatchStage =
  | 'request_created'
  | 'officer_review'
  | 'bus_dispatched'
  | 'passengers_notified';

export interface EmergencyDispatchRequest {
  id: string;
  stopId: string;
  stopName: string;
  routeNumber: string;
  standbyBusId: string;
  standbyBusCode: string;
  hazardType: string;
  priority: 'Very high' | 'High';
  recommendedAction: string;
  approvalRole: string;
  stage: DispatchStage;
  etaMinutes: number;
  createdAt: string;
  approvedBy?: string;
  approvedAt?: string;
}

export interface ToastItem {
  id: string;
  title: string;
  description: string;
  tone: 'cyan' | 'emerald' | 'amber' | 'red';
}

export type DemoPresetId = 'kr_market_rain' | 'silk_board_rush' | 'reset_default';

export interface PassengerJourneyQuery {
  currentStopId: string;
  destinationStopId: string;
  waitingGroupSize: number;
  preferredRoute: string; // 'ANY' or routeNumber
  submitted: boolean;
  submittedAt?: string;
}

export interface DepotAuthState {
  isAuthenticated: boolean;
  officerEmail: string | null;
  authorizedEmails: string[];
  setupPin: string;
  conductorPin: string;
}
