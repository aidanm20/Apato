const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY;

// category: e.g. "grocery_or_supermarket", "park", "gym"
export async function getNearbyAmenities({ lat, lng, category, keyword = null, radiusMeters = 1600 }) {
  if (!GOOGLE_PLACES_API_KEY) throw new Error('Google Places API key is not configured.');
  if (lat == null || lng == null) return [];

  const url = new URL('https://maps.googleapis.com/maps/api/place/nearbysearch/json');
  url.searchParams.set('location', `${lat},${lng}`);
  url.searchParams.set('radius', String(radiusMeters));
  url.searchParams.set('type', category);
  if (keyword) url.searchParams.set('keyword', keyword);
  url.searchParams.set('key', GOOGLE_PLACES_API_KEY);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Places API HTTP ${res.status}`);
  }

  const data = await res.json();

  // Google returns HTTP 200 even on API errors — the real result is in `status`.
  // ZERO_RESULTS is a legitimate "nothing nearby"; anything else is a failure
  // and must not be silently treated as zero results (that would look like
  // real signal in scoring instead of a data-fetch failure).
  if (data.status === 'ZERO_RESULTS') return [];
  if (data.status !== 'OK') {
    throw new Error(`Places API error: ${data.status} ${data.error_message ?? ''}`.trim());
  }

  return (data.results ?? []).map((place) => ({
    placeName: place.name,
    lat: place.geometry?.location?.lat ?? null,
    lng: place.geometry?.location?.lng ?? null,
    raw: place,
  }));
}
