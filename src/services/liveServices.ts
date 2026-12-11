export interface StopPoint {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

export interface LiveWeatherData {
  temperatureC: number;
  rainMm: number;
  weatherCode: number;
  conditionText: string;
  hazardActive: boolean;
  hazardType: 'NONE' | 'HEAVY_RAIN' | 'EXTREME_HEAT';
  hazardLabel: string;
  updatedAt: string;
}

export interface GpsResult {
  userLat: number;
  userLng: number;
  nearestStop: StopPoint;
  distanceKm: number;
  usedFallback: boolean;
}

// 1. HAVERSINE DISTANCE (KM)
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// 2. REAL BROWSER GPS + NEAREST BENGALURU STOP DETECTION
export function detectNearestStop(stops: StopPoint[]): Promise<GpsResult> {
  return new Promise((resolve) => {
    const fallbackStop = stops.find((s) => s.name.toLowerCase().includes('kr market')) || stops[0];

    if (!navigator.geolocation) {
      resolve({
        userLat: fallbackStop.lat,
        userLng: fallbackStop.lng,
        nearestStop: fallbackStop,
        distanceKm: 0,
        usedFallback: true,
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        let nearest = fallbackStop;
        let minDist = Infinity;

        for (const stop of stops) {
          const d = haversineKm(latitude, longitude, stop.lat, stop.lng);
          if (d < minDist) {
            minDist = d;
            nearest = stop;
          }
        }

        resolve({
          userLat: latitude,
          userLng: longitude,
          nearestStop: nearest,
          distanceKm: Number(minDist.toFixed(2)),
          usedFallback: false,
        });
      },
      () => {
        resolve({
          userLat: fallbackStop.lat,
          userLng: fallbackStop.lng,
          nearestStop: fallbackStop,
          distanceKm: 0,
          usedFallback: true,
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  });
}

// 3. REAL LIVE BENGALURU WEATHER (OPEN-METEO — FREE, NO API KEY)
export async function fetchLiveWeather(lat = 12.9716, lng = 77.5946): Promise<LiveWeatherData> {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation,rain,weather_code`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Weather API failed');
    const data = await res.json();
    const c = data.current;

    const temp = Number(c.temperature_2m ?? 26);
    const rain = Number(c.rain ?? c.precipitation ?? 0);
    const code = Number(c.weather_code ?? 0);

    const isHeavyRain = rain >= 5 || [63, 65, 81, 82, 95, 96, 99].includes(code);
    const isExtremeHeat = temp >= 38;

    let conditionText = 'Clear / Partly Cloudy';
    if (isHeavyRain) conditionText = 'Heavy Rain';
    else if (rain > 0 || [51, 53, 55, 61, 80].includes(code)) conditionText = 'Light Rain';
    else if (isExtremeHeat) conditionText = 'Extreme Heat';
    else if ([1, 2, 3].includes(code)) conditionText = 'Cloudy';

    return {
      temperatureC: Math.round(temp),
      rainMm: rain,
      weatherCode: code,
      conditionText,
      hazardActive: isHeavyRain || isExtremeHeat,
      hazardType: isHeavyRain ? 'HEAVY_RAIN' : isExtremeHeat ? 'EXTREME_HEAT' : 'NONE',
      hazardLabel: isHeavyRain
        ? 'Heavy rain · hazard active'
        : isExtremeHeat
        ? 'Extreme heat · hazard active'
        : `${Math.round(temp)}°C · ${conditionText}`,
      updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  } catch {
    return {
      temperatureC: 26,
      rainMm: 0,
      weatherCode: 1,
      conditionText: 'Partly Cloudy (Offline fallback)',
      hazardActive: false,
      hazardType: 'NONE',
      hazardLabel: '26°C · Partly Cloudy',
      updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  }
}

// 4. REAL ROAD-FOLLOWING ROUTE POLYLINE (OSRM — FREE, NO API KEY, WITH SAFE FALLBACK)
export async function fetchRoadRoute(points: Array<[number, number]>): Promise<Array<[number, number]>> {
  if (points.length < 2) return points;
  try {
    const coordsStr = points.map(([lat, lng]) => `${lng},${lat}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coordsStr}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    if (!res.ok) return points;
    const data = await res.json();
    const geom = data?.routes?.[0]?.geometry?.coordinates;
    if (!Array.isArray(geom) || geom.length === 0) return points;
    return geom.map(([lng, lat]: [number, number]) => [lat, lng]);
  } catch {
    return points;
  }
}
