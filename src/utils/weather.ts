import { IconName } from '../types';

export interface WeatherSnapshot {
  city: string;
  tempC: number;
  highC: number;
  lowC: number;
  condition: string;
  icon: IconName;
  updatedAt: number;
}

const CACHE_KEY = 'tv_launcher_weather_cache_v1';
const CACHE_TTL_MS = 30 * 60_000;

function mapWmoCode(code: number): { condition: string; icon: IconName } {
  if (code === 0) return { condition: 'Clear', icon: 'sun' };
  if (code === 1 || code === 2) return { condition: 'Partly Cloudy', icon: 'cloud' };
  if (code === 3 || code === 45 || code === 48) return { condition: 'Cloudy', icon: 'cloud' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { condition: 'Rain', icon: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'Snow', icon: 'snow' };
  }
  if (code >= 95) return { condition: 'Thunderstorm', icon: 'storm' };
  return { condition: 'Clear', icon: 'sun' };
}

export function loadCachedWeather(): WeatherSnapshot | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherSnapshot;
    if (!parsed || typeof parsed.tempC !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCachedWeather(snapshot: WeatherSnapshot): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

interface GeoCoords {
  lat: number;
  lon: number;
  city: string;
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(id);
  }
}

async function detectLocation(): Promise<GeoCoords | null> {
  try {
    const res = await fetchWithTimeout('https://ipwho.is/', 5500);
    if (res.ok) {
      const data = (await res.json()) as {
        success?: boolean;
        latitude?: number;
        longitude?: number;
        city?: string;
        region?: string;
      };
      if (
        data.success !== false &&
        typeof data.latitude === 'number' &&
        typeof data.longitude === 'number'
      ) {
        return {
          lat: data.latitude,
          lon: data.longitude,
          city: data.city || data.region || 'Local Weather',
        };
      }
    }
  } catch {
    // try fallback below
  }

  try {
    const res = await fetchWithTimeout('https://get.geojs.io/v1/ip/geo.json', 5500);
    if (res.ok) {
      const data = (await res.json()) as {
        latitude?: string;
        longitude?: string;
        city?: string;
        region?: string;
      };
      const lat = Number(data.latitude);
      const lon = Number(data.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          lat,
          lon,
          city: data.city || data.region || 'Local Weather',
        };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

export async function fetchLiveWeather(force = false): Promise<WeatherSnapshot | null> {
  const cached = loadCachedWeather();
  if (!force && cached && Date.now() - cached.updatedAt < CACHE_TTL_MS) {
    return cached;
  }

  const coords = await detectLocation();
  if (!coords) return cached;

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(coords.lat))}` +
      `&longitude=${encodeURIComponent(String(coords.lon))}` +
      `&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;
    const res = await fetchWithTimeout(url, 6500);
    if (!res.ok) return cached;
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
      daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[] };
    };
    const temp = data.current?.temperature_2m;
    if (typeof temp !== 'number') return cached;
    const mapped = mapWmoCode(data.current?.weather_code ?? 0);
    const high = data.daily?.temperature_2m_max?.[0] ?? temp;
    const low = data.daily?.temperature_2m_min?.[0] ?? temp;
    const snapshot: WeatherSnapshot = {
      city: coords.city,
      tempC: Math.round(temp),
      highC: Math.round(high),
      lowC: Math.round(low),
      condition: mapped.condition,
      icon: mapped.icon,
      updatedAt: Date.now(),
    };
    saveCachedWeather(snapshot);
    return snapshot;
  } catch {
    return cached;
  }
}
