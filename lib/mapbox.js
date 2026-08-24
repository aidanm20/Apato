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

const MAJOR_ROAD_CLASSES = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary']);

export async function getNearbyMajorRoads({ lat, lng, radiusMeters = 500 }) {
  if (!MAPBOX_TOKEN) throw new Error('MAPBOX_TOKEN is not configured.');
  if (lat == null || lng == null) return [];

  const params = new URLSearchParams({
    radius: String(radiusMeters),
    limit: '50',
    layers: 'road',
    geometry: 'linestring',
    access_token: MAPBOX_TOKEN,
  });
  const url = `https://api.mapbox.com/v4/mapbox.mapbox-streets-v8/tilequery/${lng},${lat}.json?${params}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Mapbox Tilequery HTTP ${response.status}`);
  const data = await response.json();
  const nearestByRoad = new Map();

  for (const feature of data.features ?? []) {
    const roadClass = feature.properties?.class;
    if (!MAJOR_ROAD_CLASSES.has(roadClass)) continue;
    const distance = Number(feature.properties?.tilequery?.distance);
    if (!Number.isFinite(distance)) continue;
    const name = feature.properties?.name_en ?? feature.properties?.name ?? `${roadClass} road`;
    const key = `${name}:${roadClass}`;
    const current = nearestByRoad.get(key);
    if (current && current.raw.properties.tilequery.distance <= distance) continue;
    nearestByRoad.set(key, {
      placeName: name,
      lat: feature.geometry?.coordinates?.[1] ?? null,
      lng: feature.geometry?.coordinates?.[0] ?? null,
      raw: feature,
    });
  }

  return [...nearestByRoad.values()].sort((left, right) => (
    left.raw.properties.tilequery.distance - right.raw.properties.tilequery.distance
  ));
}

// Returns distance (meters) and duration (minutes) between two points, or
// null if unavailable. Routing (walk/bike/drive/transit) goes through the
// Google Routes API — Mapbox is only used above for geocoding.
export async function getCommute({ originLat, originLng, destLat, destLng, mode = 'transit' }) {
  if (originLat == null || originLng == null || destLat == null || destLng == null) return null;
  return getGoogleRoute({ originLat, originLng, destLat, destLng, mode });
}
