const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY;

// category: e.g. "grocery_or_supermarket", "park", "gym"
export async function getNearbyAmenities({ lat, lng, category, radiusMeters = 1600 }) {
  if (!GOOGLE_PLACES_API_KEY || lat == null || lng == null) return [];

  const url = new URL('https://maps.googleapis.com/maps/api/place/nearbysearch/json');
  url.searchParams.set('location', `${lat},${lng}`);
  url.searchParams.set('radius', String(radiusMeters));
  url.searchParams.set('type', category);
  url.searchParams.set('key', GOOGLE_PLACES_API_KEY);

  const res = await fetch(url);
  if (!res.ok) return [];

  const data = await res.json();
  return (data.results ?? []).map((place) => ({
    placeName: place.name,
    lat: place.geometry?.location?.lat ?? null,
    lng: place.geometry?.location?.lng ?? null,
    raw: place,
  }));
}
