import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  BusRoute,
  BusStop,
  BusVehicle,
  EmergencyDispatchRequest,
  TrafficDelaySegment,
} from '../types/transit';
import { calculateAvailableCapacity, getStopDemandStatus } from '../utils/transitMath';
import { fetchRoadRoute } from '../services/liveServices';

interface BengaluruMapProps {
  mode: 'passenger' | 'depot';
  stops: BusStop[];
  stopsById: Record<string, BusStop>;
  routes: BusRoute[];
  routesById: Record<string, BusRoute>;
  buses: BusVehicle[];
  trafficDelays: TrafficDelaySegment[];
  focusStopId?: string;
  destinationStopId?: string;
  trackedBusId?: string;
  userGpsLocation?: { lat: number; lng: number } | null;
  activeDispatch?: EmergencyDispatchRequest;
  selectedStopId?: string;
  onSelectStop?: (stopId: string) => void;
  heightClass?: string;
  resizeTrigger?: string | number;
}

export const BengaluruMap: React.FC<BengaluruMapProps> = ({
  mode,
  stops,
  stopsById,
  routes,
  routesById,
  buses,
  trafficDelays,
  focusStopId,
  destinationStopId,
  trackedBusId,
  userGpsLocation,
  activeDispatch,
  selectedStopId,
  onSelectStop,
  heightClass = 'h-[340px] sm:h-[420px]',
  resizeTrigger,
}) => {
  const [tileMode, setTileMode] = useState<'carto' | 'osm_dark' | 'osm_street'>('carto');
  const [roadPaths, setRoadPaths] = useState<Record<string, Array<[number, number]>>>({});
  const fetchedRoutesRef = useRef<Set<string>>(new Set());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layersRef = useRef<{
    routes: L.LayerGroup;
    delays: L.LayerGroup;
    stops: L.LayerGroup;
    user: L.LayerGroup;
    busMarkers: Map<string, L.Marker>;
    stopMarkers: Map<string, L.Marker>;
  } | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] =
      focusStopId && stopsById[focusStopId]
        ? [stopsById[focusStopId].lat, stopsById[focusStopId].lng]
        : [12.9565, 77.5905];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: mode === 'passenger' ? 14 : 12,
      zoomControl: true,
      attributionControl: false,
    });

    const routesGroup = L.layerGroup().addTo(map);
    const delaysGroup = L.layerGroup().addTo(map);
    const stopsGroup = L.layerGroup().addTo(map);
    const userGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    layersRef.current = {
      routes: routesGroup,
      delays: delaysGroup,
      stops: stopsGroup,
      user: userGroup,
      busMarkers: new Map(),
      stopMarkers: new Map(),
    };

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(containerRef.current);

    // Ensure Leaflet recalculates dimensions after CSS/motion transitions settle
    const t1 = window.setTimeout(() => map.invalidateSize({ animate: false }), 100);
    const t2 = window.setTimeout(() => map.invalidateSize({ animate: false }), 350);
    const t3 = window.setTimeout(() => map.invalidateSize({ animate: false }), 800);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layersRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-measure Leaflet canvas whenever step/tab layout changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = window.setTimeout(() => map.invalidateSize({ animate: false }), 120);
    return () => window.clearTimeout(t);
  }, [resizeTrigger]);

  // Manage tile layer & automatic fallback if CartoDB tiles fail to load
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }

    let tileErrorCount = 0;
    const url =
      tileMode === 'carto'
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

    const layer = L.tileLayer(url, {
      maxZoom: 19,
      ...(tileMode === 'carto' ? { subdomains: 'abcd' } : {}),
    });

    layer.on('tileerror', () => {
      tileErrorCount += 1;
      if (tileMode === 'carto' && tileErrorCount >= 3) {
        setTileMode('osm_dark');
      }
    });

    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [tileMode]);

  // Recenter smoothly when focusStopId or trackedBusId changes significantly in passenger mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (mode === 'passenger' && focusStopId && stopsById[focusStopId]) {
      const stop = stopsById[focusStopId];
      const tracked = buses.find((b) => b.id === trackedBusId);
      if (tracked) {
        const bounds = L.latLngBounds([
          [stop.lat, stop.lng],
          [tracked.lat, tracked.lng],
        ]);
        if (destinationStopId && stopsById[destinationStopId]) {
          bounds.extend([stopsById[destinationStopId].lat, stopsById[destinationStopId].lng]);
        }
        map.fitBounds(bounds.pad(0.28), { animate: true, duration: 0.6, maxZoom: 15 });
      } else {
        map.setView([stop.lat, stop.lng], 14, { animate: true });
      }
    }
  }, [mode, focusStopId, destinationStopId, trackedBusId]);

  // Fetch real OSRM road-following geometries for priority & tracked routes
  useEffect(() => {
    let cancelled = false;
    const trackedBus = buses.find((b) => b.id === trackedBusId);
    const targetRouteIds = new Set<string>(['12A', '15B', '24C']);
    if (trackedBus?.routeId) targetRouteIds.add(trackedBus.routeId);
    if (mode === 'depot') {
      routes.slice(0, 8).forEach((r) => targetRouteIds.add(r.id));
    }

    targetRouteIds.forEach((rId) => {
      if (fetchedRoutesRef.current.has(rId)) return;
      const route = routesById[rId];
      if (!route) return;
      const pts = route.stopIds
        .map((id) => stopsById[id])
        .filter(Boolean)
        .map((s) => [s.lat, s.lng] as [number, number]);
      if (pts.length < 2) return;

      fetchedRoutesRef.current.add(rId);
      fetchRoadRoute(pts).then((roadCoords) => {
        if (!cancelled && roadCoords.length >= 2) {
          setRoadPaths((prev) => ({ ...prev, [rId]: roadCoords }));
        }
      });
    });

    return () => {
      cancelled = true;
    };
  }, [routes, routesById, stopsById, buses, trackedBusId, mode]);

  const trackedRouteId = buses.find((b) => b.id === trackedBusId)?.routeId;

  // Render route polylines & traffic delay markers
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    layers.routes.clearLayers();
    layers.delays.clearLayers();

    routes.forEach((route) => {
      const stopCoords = route.stopIds
        .map((id) => stopsById[id])
        .filter(Boolean)
        .map((s) => [s.lat, s.lng] as [number, number]);

      if (stopCoords.length < 2) return;
      const coords = roadPaths[route.id] ?? stopCoords;

      const isTrackedRoute = trackedRouteId === route.id;
      const isEmergencyRoute = route.routeNumber === '24C';

      if (mode === 'passenger' && !isTrackedRoute && !isEmergencyRoute) {
        L.polyline(coords, {
          color: '#334155',
          weight: 2,
          opacity: 0.25,
        }).addTo(layers.routes);
        return;
      }

      if (isEmergencyRoute && activeDispatch) {
        L.polyline(coords, {
          color: '#F59E0B',
          weight: 5,
          opacity: 0.9,
          dashArray: '9 8',
        }).addTo(layers.routes);
        return;
      }

      L.polyline(coords, {
        color: isTrackedRoute ? '#60A5FA' : route.color,
        weight: isTrackedRoute ? 4.5 : 2.5,
        opacity: isTrackedRoute ? 0.94 : 0.45,
      }).addTo(layers.routes);
    });

    // Orange dotted traffic-delay segments & alert markers
    trafficDelays.forEach((delay) => {
      const from = stopsById[delay.fromStopId];
      const to = stopsById[delay.toStopId];
      if (from && to) {
        L.polyline(
          [
            [from.lat, from.lng],
            [to.lat, to.lng],
          ],
          {
            color: '#F59E0B',
            weight: 4,
            opacity: 0.9,
            dashArray: '4 7',
          }
        ).addTo(layers.routes);
      }

      const delayIcon = L.divIcon({
        className: 'traffic-delay-icon',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        html: `
          <div style="width:28px;height:28px;border-radius:9999px;background:rgba(245,158,11,0.18);border:1.5px solid #F59E0B;display:flex;align-items:center;justify-content:center;box-shadow:0 0 12px rgba(245,158,11,0.45);">
            <span style="color:#FBBF24;font-size:12px;font-weight:700;font-family:'JetBrains Mono',monospace;">!</span>
          </div>
        `,
      });

      const marker = L.marker([delay.lat, delay.lng], { icon: delayIcon });
      marker.bindPopup(`
        <div style="min-width:190px;font-size:12px;">
          <div style="font-weight:700;color:#FBBF24;margin-bottom:4px;">Traffic Delay · +${delay.delayMinutes} min</div>
          <div style="color:#E2E8F0;margin-bottom:3px;">Routes: ${delay.routeCode}</div>
          <div style="color:#94A3B8;">${delay.reason}</div>
        </div>
      `);
      marker.addTo(layers.delays);
    });
  }, [routes, stopsById, trafficDelays, mode, trackedRouteId, activeDispatch, roadPaths]);

  // Render stops with color-coded demand and pulsing crowd-alert rings
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    layers.stops.clearLayers();
    layers.stopMarkers.clear();

    stops.forEach((stop) => {
      const demandStatus = getStopDemandStatus(stop);
      const isFocus = stop.id === focusStopId || stop.id === selectedStopId;
      const isDest = stop.id === destinationStopId;

      let dotColor = '#34D399'; // Emerald
      let ringHtml = '';

      if (stop.isDepot) {
        dotColor = '#FBBF24';
      } else if (demandStatus === 'crowded') {
        dotColor = '#F87171';
        ringHtml = `<div class="crowd-pulse-ring" style="position:absolute;left:50%;top:50%;width:28px;height:28px;border-radius:9999px;border:2px solid #F87171;background:rgba(248,113,113,0.2);pointer-events:none;"></div>`;
      } else if (demandStatus === 'limited') {
        dotColor = '#FBBF24';
      }

      if (isFocus && !stop.isDepot) {
        ringHtml += `<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:24px;height:24px;border-radius:9999px;border:2px solid #60A5FA;pointer-events:none;"></div>`;
      }

      const labelText =
        isFocus || isDest || (mode === 'depot' && (demandStatus === 'crowded' || stop.id === 'DEP01'))
          ? stop.name.replace(' Bus Stop', '').replace(' Junction', '').replace('Depot 7 - ', '')
          : '';

      const icon = L.divIcon({
        className: 'bmtc-stop-icon',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        html: `
          <div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;cursor:pointer;">
            ${ringHtml}
            <div style="width:${stop.isDepot ? 14 : isFocus ? 13 : 10}px;height:${stop.isDepot ? 14 : isFocus ? 13 : 10}px;border-radius:${stop.isDepot ? '4px' : '9999px'};background:${dotColor};border:2px solid #05070A;position:relative;z-index:2;"></div>
            ${
              labelText
                ? `<div style="position:absolute;top:20px;left:50%;transform:translateX(-50%);white-space:nowrap;background:rgba(14,18,27,0.94);color:${isFocus ? '#93C5FD' : '#E2E8F0'};border:1px solid rgba(255,255,255,0.14);padding:1px 6px;border-radius:6px;font-size:10px;font-weight:600;pointer-events:none;z-index:3;">${labelText}${!stop.isDepot && demandStatus === 'crowded' ? ` · ${stop.waitingDemand}` : ''}</div>`
                : ''
            }
          </div>
        `,
      });

      const marker = L.marker([stop.lat, stop.lng], { icon });
      marker.bindPopup(`
        <div style="min-width:195px;font-size:12px;">
          <div style="font-weight:700;color:#F8FAFC;margin-bottom:2px;">${stop.name}</div>
          <div style="color:#94A3B8;font-size:11px;margin-bottom:6px;">${stop.code} · ${stop.area} (${stop.zone})</div>
          ${
            stop.isDepot
              ? `<div style="color:#FBBF24;font-weight:600;">Standby Fleet: ${(stop.standbyBuses ?? []).join(', ') || 'Ready'}</div>
                 <div style="color:#94A3B8;font-size:11px;margin-top:2px;">Officer: ${stop.officerEmail ?? 'bmtc.depot.official@gmail.com'}</div>`
              : `<div style="display:flex;justify-content:space-between;color:#E2E8F0;"><span>Waiting demand:</span><strong style="font-family:'JetBrains Mono',monospace;color:${dotColor};">${stop.waitingDemand} pax</strong></div>
                 <div style="display:flex;justify-content:space-between;color:#94A3B8;font-size:11px;margin-top:2px;"><span>Demand status:</span><span>${stop.demandLevel}</span></div>`
          }
        </div>
      `);

      marker.on('click', () => {
        if (onSelectStop && !stop.isDepot) {
          onSelectStop(stop.id);
        }
      });

      marker.addTo(layers.stops);
      layers.stopMarkers.set(stop.id, marker);
    });
  }, [stops, mode, focusStopId, destinationStopId, selectedStopId, onSelectStop]);

  // Render User Live GPS Marker
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;
    layers.user.clearLayers();

    if (userGpsLocation) {
      const gpsIcon = L.divIcon({
        className: 'user-gps-marker',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        html: `
          <div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
            <div class="user-gps-ring" style="position:absolute;left:50%;top:50%;width:26px;height:26px;border-radius:9999px;background:rgba(59,130,246,0.35);"></div>
            <div style="width:12px;height:12px;border-radius:9999px;background:#3B82F6;border:2.5px solid #FFFFFF;box-shadow:0 0 10px rgba(59,130,246,0.9);position:relative;z-index:2;"></div>
          </div>
        `,
      });
      L.marker([userGpsLocation.lat, userGpsLocation.lng], { icon: gpsIcon })
        .bindPopup('<div style="font-size:12px;font-weight:600;">Your Live GPS Location</div>')
        .addTo(layers.user);
    }
  }, [userGpsLocation]);

  // Update moving Bus Markers smoothly every 2 seconds without recreating existing markers
  useEffect(() => {
    const map = mapRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;

    const visibleBusIds = new Set<string>();

    buses.forEach((bus) => {
      if (bus.status === 'standby' && mode === 'passenger') return;
      visibleBusIds.add(bus.id);

      const avail = calculateAvailableCapacity(
        bus.capacity,
        bus.currentPassengers,
        bus.expectedAlighting
      );
      const isTracked = bus.id === trackedBusId;
      const isDispatched = bus.status === 'dispatched';

      let badgeBg = '#34D399';
      if (isDispatched) badgeBg = '#FBBF24';
      else if (avail <= 0) badgeBg = '#F87171';
      else if (avail <= 10) badgeBg = '#FBBF24';

      const iconHtml = `
        <div style="display:flex;align-items:center;gap:4px;background:${isTracked ? '#2563EB' : isDispatched ? '#FBBF24' : '#0E121B'};color:${isTracked ? '#FFFFFF' : isDispatched ? '#05070A' : '#F8FAFC'};border:1.5px solid ${isTracked ? '#93C5FD' : badgeBg};border-radius:9999px;padding:3px 8px;box-shadow:0 4px 12px rgba(0,0,0,0.5);white-space:nowrap;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;">
          <span>${bus.routeNumber}</span>
          <span style="background:${isTracked ? 'rgba(255,255,255,0.2)' : isDispatched ? 'rgba(5,7,10,0.18)' : badgeBg};color:${isTracked ? '#FFFFFF' : '#05070A'};padding:0 5px;border-radius:9999px;font-size:10px;">${bus.status === 'standby' ? 'DEPOT' : `${avail} free`}</span>
        </div>
      `;

      const busIcon = L.divIcon({
        className: 'bus-marker-smooth',
        iconSize: [90, 26],
        iconAnchor: [45, 13],
        html: iconHtml,
      });

      const route = routesById[bus.routeId];
      const popupHtml = `
        <div style="min-width:195px;font-size:12px;">
          <div style="font-weight:700;color:#60A5FA;margin-bottom:2px;">BMTC Route ${bus.routeNumber} · ${bus.busCode}</div>
          <div style="color:#9CA3AF;font-size:11px;margin-bottom:6px;">${route?.name ?? ''}</div>
          <div style="display:flex;justify-content:space-between;"><span>Onboard:</span><strong style="font-family:'JetBrains Mono',monospace;">${bus.currentPassengers}/${bus.capacity}</strong></div>
          <div style="display:flex;justify-content:space-between;"><span>Expected alighting:</span><strong style="font-family:'JetBrains Mono',monospace;">+${bus.expectedAlighting}</strong></div>
          <div style="display:flex;justify-content:space-between;margin-top:4px;padding-top:4px;border-top:1px solid rgba(255,255,255,0.1);"><span>Available capacity:</span><strong style="font-family:'JetBrains Mono',monospace;color:${badgeBg};">${avail} seats</strong></div>
        </div>
      `;

      const existing = layers.busMarkers.get(bus.id);
      if (existing) {
        existing.setLatLng([bus.lat, bus.lng]);
        existing.setIcon(busIcon);
        existing.setPopupContent(popupHtml);
      } else {
        const marker = L.marker([bus.lat, bus.lng], {
          icon: busIcon,
          zIndexOffset: isTracked || isDispatched ? 500 : 100,
        })
          .bindPopup(popupHtml)
          .addTo(map);
        layers.busMarkers.set(bus.id, marker);
      }
    });

    // Clean up removed buses
    layers.busMarkers.forEach((marker, id) => {
      if (!visibleBusIds.has(id)) {
        marker.remove();
        layers.busMarkers.delete(id);
      }
    });
  }, [buses, mode, trackedBusId, routesById]);

  return (
    <div
      className={`relative z-0 w-full min-h-[340px] overflow-hidden rounded-[22px] border border-white/10 bg-[#05070A] ${
        tileMode === 'osm_dark' ? 'dark-osm-tiles' : ''
      } ${heightClass}`}
    >
      <div
        ref={containerRef}
        className="z-0 h-full w-full"
        style={{ minHeight: '340px', height: '100%', width: '100%' }}
      />

      {/* Map Tile Style Switcher */}
      <div className="absolute right-3 top-3 z-[400] flex items-center gap-1 rounded-full border border-white/15 bg-[#0E121B]/95 p-1 text-[11px]">
        <button
          type="button"
          onClick={() => setTileMode('carto')}
          className={`rounded-full px-2.5 py-1 font-semibold transition-colors ${
            tileMode === 'carto' ? 'pill-segment-active text-white' : 'text-[#9CA3AF] hover:text-white'
          }`}
        >
          Dark
        </button>
        <button
          type="button"
          onClick={() => setTileMode('osm_dark')}
          className={`rounded-full px-2.5 py-1 font-semibold transition-colors ${
            tileMode === 'osm_dark'
              ? 'pill-segment-active text-white'
              : 'text-[#9CA3AF] hover:text-white'
          }`}
        >
          OSM
        </button>
        <button
          type="button"
          onClick={() => setTileMode('osm_street')}
          className={`rounded-full px-2.5 py-1 font-semibold transition-colors ${
            tileMode === 'osm_street'
              ? 'pill-segment-active text-white'
              : 'text-[#9CA3AF] hover:text-white'
          }`}
        >
          Street
        </button>
      </div>

      {/* Compact Legend Overlay */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full border border-white/12 bg-[#0E121B]/95 px-3.5 py-1.5 text-[11px] text-[#9CA3AF]">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-red-400" />
          Crowded
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />
          Delay / Standby
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
          Seats free
        </span>
      </div>
    </div>
  );
};
