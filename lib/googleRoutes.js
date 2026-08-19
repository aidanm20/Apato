const GOOGLE_ROUTES_API_KEY = process.env.GOOGLE_ROUTES_API_KEY || process.env.GOOGLE_PLACES_API_KEY;
const GOOGLE_ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';

// Maps our internal commute-mode vocabulary to the Google Routes API's
// travelMode enum. Anything not listed here (e.g. a stale/unknown mode value
// left over from an old profile) is unsupported and getGoogleRoute returns
// null rather than guessing.
const TRAVEL_MODE_BY_MODE = {
  walk: 'WALK',
  bike: 'BICYCLE',
  drive: 'DRIVE',
  transit: 'TRANSIT',
};

function durationMinutes(value) {
  const seconds = Number(String(value ?? '').replace(/s$/, ''));
  return Number.isFinite(seconds) ? seconds / 60 : null;
}

function transitLines(route) {
  const lines = [];
  const seen = new Set();
  for (const leg of route.legs ?? []) {
    for (const step of leg.steps ?? []) {
      const line = step.transitDetails?.transitLine;
      if (!line) continue;
      const name = line.nameShort || line.name || line.vehicle?.name?.text;
      if (!name || seen.has(name)) continue;
      seen.add(name);
      lines.push({
        name,
        type: line.vehicle?.type ?? null,
        color: line.color ?? null,
      });
    }
  }
  return lines;
}

// Routes a single origin/destination pair via the Google Routes API for
// whichever travel mode we track (walk/bike/drive/transit). Returns null if
// the mode isn't one we know how to route, coordinates are missing, the key
// isn't configured, or Google couldn't find a route.
export async function getGoogleRoute({ originLat, originLng, destLat, destLng, mode }) {
  const travelMode = TRAVEL_MODE_BY_MODE[mode];
  if (!GOOGLE_ROUTES_API_KEY || !travelMode) return null;
  if (originLat == null || originLng == null || destLat == null || destLng == null) return null;

  try {
    const response = await fetch(GOOGLE_ROUTES_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': GOOGLE_ROUTES_API_KEY,
        'X-Goog-FieldMask': [
          'routes.duration',
          'routes.distanceMeters',
          'routes.polyline.geoJsonLinestring',
          'routes.legs.steps.travelMode',
          'routes.legs.steps.transitDetails.transitLine',
        ].join(','),
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: originLat, longitude: originLng } } },
        destination: { location: { latLng: { latitude: destLat, longitude: destLng } } },
        travelMode,
        // Routing preference is only meaningful (and only accepted by the
        // API) for DRIVE and TWO_WHEELER.
        ...(travelMode === 'DRIVE' ? { routingPreference: 'TRAFFIC_AWARE' } : {}),
        polylineEncoding: 'GEO_JSON_LINESTRING',
        polylineQuality: 'OVERVIEW',
        languageCode: 'en-US',
        units: 'IMPERIAL',
      }),
    });
    if (!response.ok) {
      console.error(`Google Routes request failed with HTTP ${response.status} for mode ${mode}.`);
      return null;
    }
    const data = await response.json();
    const route = data.routes?.[0];
    const minutes = durationMinutes(route?.duration);
    if (!route || minutes == null) return null;

    return {
      distanceMeters: route.distanceMeters ?? null,
      durationMinutes: minutes,
      mode,
      provider: 'google_routes',
      isEstimate: false,
      geometry: route.polyline?.geoJsonLinestring ?? null,
      transitLines: mode === 'transit' ? transitLines(route) : [],
    };
  } catch (error) {
    console.error('Google Routes request failed:', error.message);
    return null;
  }
}
