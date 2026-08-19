import { getGoogleRoute } from '@/lib/googleRoutes';

const MAPBOX_TOKEN = process.env.MAPBOX_TOKEN;

// Forward geocode a free-text address to coordinates. Used when a property or
// commute destination has an address but no lat/lng yet.
export async function geocodeAddress(address, options = {}) {
  if (!MAPBOX_TOKEN || !address) return null;

  const params = new URLSearchParams({ limit: '1', access_token: MAPBOX_TOKEN });
  if (options.bbox) params.set('bbox', options.bbox.join(','));
  if (options.proximity) params.set('proximity', options.proximity.join(','));
  if (options.country) params.set('country', options.country);
  if (options.types) params.set('types', options.types.join(','));
  const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(address)}.json?${params}`;
  const res = await fetch(url);
  if (!res.ok) return null;

  const data = await res.json();
  const feature = data.features?.[0];
  if (!feature) return null;

  const [lng, lat] = feature.center;
  return { lat, lng };
}

// Returns distance (meters) and duration (minutes) between two points, or
// null if unavailable. Routing (walk/bike/drive/transit) goes through the
// Google Routes API — Mapbox is only used above for geocoding.
export async function getCommute({ originLat, originLng, destLat, destLng, mode = 'transit' }) {
  if (originLat == null || originLng == null || destLat == null || destLng == null) return null;
  return getGoogleRoute({ originLat, originLng, destLat, destLng, mode });
}
