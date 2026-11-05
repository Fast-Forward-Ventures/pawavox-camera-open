import * as Location from 'expo-location';

export type LocationFix = {
  label: string | null;
  latitude: number | null;
  longitude: number | null;
};

let cache: { fix: LocationFix; at: number } | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000;

export async function getCoarseLocation(): Promise<LocationFix> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.fix;
  }

  const existing = await Location.getForegroundPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted' && existing.canAskAgain) {
    const req = await Location.requestForegroundPermissionsAsync();
    status = req.status;
  }
  if (status !== 'granted') {
    const fix = { label: null, latitude: null, longitude: null };
    cache = { fix, at: Date.now() };
    return fix;
  }

  let coords: { latitude: number; longitude: number };
  try {
    const pos = await Location.getLastKnownPositionAsync({
      maxAge: 60_000,
      requiredAccuracy: 1000,
    });
    if (pos) {
      coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    } else {
      const fresh = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Low,
      });
      coords = { latitude: fresh.coords.latitude, longitude: fresh.coords.longitude };
    }
  } catch {
    const fix = { label: null, latitude: null, longitude: null };
    cache = { fix, at: Date.now() };
    return fix;
  }

  let label: string | null = null;
  try {
    const results = await Location.reverseGeocodeAsync(coords);
    const top = results[0];
    if (top) {
      const city = top.city ?? top.subregion ?? top.region ?? null;
      const country = top.country ?? null;
      label = [city, country].filter(Boolean).join(', ') || null;
    }
  } catch {}

  const fix: LocationFix = {
    label,
    latitude: coords.latitude,
    longitude: coords.longitude,
  };
  cache = { fix, at: Date.now() };
  return fix;
}

export function clearLocationCache() {
  cache = null;
}
