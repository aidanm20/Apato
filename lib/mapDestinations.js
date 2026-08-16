import { getCommute } from './mapbox';
import { getNearbyAmenities } from './places';
import { haversineMeters } from './geo';
import { AMENITY_CATEGORY_KEYWORDS, buildAmenityCategories } from './amenityCategories';

const MAX_NEARBY = 3; // default when the caller doesn't specify a count
const MIN_NEARBY = 1;
const MAX_NEARBY_CAP = 6; // upper bound for the results-page slider
const SEARCH_RADIUS_METERS = 3000;

function clampMaxNearby(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return MAX_NEARBY;
  return Math.min(MAX_NEARBY_CAP, Math.max(MIN_NEARBY, Math.round(n)));
}

// Live, un-persisted route lookup for the map's "route by mode / destination"
// controls — separate from the stored commute_results/nearby_amenities tables,
// which only ever hold the profile's single saved work destination and mode.
// destinationType is either 'work' (profile.commute_lat/lng) or a Google
// Places type from AMENITY_CATEGORY_KEYWORDS (e.g. 'gym', 'supermarket').
export async function getMapRoutes({ properties, profile, mode, destinationType, maxNearby }) {
  const withCoords = (properties ?? []).filter((p) => p.lat != null && p.lng != null);
  const nearbyLimit = clampMaxNearby(maxNearby);

  if (destinationType === 'work') {
    if (profile?.commute_lat == null || profile?.commute_lng == null) {
      return { destinationType, mode, routesByPropertyId: {} };
    }

    const entries = await Promise.all(withCoords.map(async (property) => {
      const commute = await getCommute({
        originLat: property.lat,
        originLng: property.lng,
        destLat: profile.commute_lat,
        destLng: profile.commute_lng,
        mode,
      });
      const routes = commute
        ? [{
            label: profile.commute_destination_address ?? 'Work',
            lat: profile.commute_lat,
            lng: profile.commute_lng,
            distanceMeters: commute.distanceMeters,
            durationMinutes: commute.durationMinutes,
            isEstimate: commute.isEstimate,
            geometry: commute.geometry ?? null,
            provider: commute.provider ?? 'mapbox',
            transitLines: commute.transitLines ?? [],
          }]
        : [];
      return [property.id, routes];
    }));

    return { destinationType, mode, routesByPropertyId: Object.fromEntries(entries) };
  }

  const category = [
    ...buildAmenityCategories(profile),
    ...AMENITY_CATEGORY_KEYWORDS.map((item) => ({ ...item, key: item.type })),
  ].find((item) => (item.key ?? item.type) === destinationType);
  if (!category) return { destinationType, mode, routesByPropertyId: {} };

  const entries = await Promise.all(withCoords.map(async (property) => {
    const places = await getNearbyAmenities({
      lat: property.lat,
      lng: property.lng,
      category: category.type,
      keyword: category.keyword,
      radiusMeters: SEARCH_RADIUS_METERS,
    });

    const nearest = places
      .filter((p) => p.lat != null && p.lng != null)
      .map((p) => ({ ...p, straightLineMeters: haversineMeters(property.lat, property.lng, p.lat, p.lng) }))
      .sort((a, b) => a.straightLineMeters - b.straightLineMeters)
      .slice(0, nearbyLimit);

    const routes = await Promise.all(nearest.map(async (place) => {
      const commute = await getCommute({
        originLat: property.lat,
        originLng: property.lng,
        destLat: place.lat,
        destLng: place.lng,
        mode,
      });
      return {
        label: place.placeName,
        lat: place.lat,
        lng: place.lng,
        distanceMeters: commute?.distanceMeters ?? place.straightLineMeters,
        durationMinutes: commute?.durationMinutes ?? null,
        isEstimate: commute?.isEstimate ?? false,
        geometry: commute?.geometry ?? null,
        provider: commute?.provider ?? (commute ? 'mapbox' : null),
        transitLines: commute?.transitLines ?? [],
      };
    }));

    return [property.id, routes];
  }));

  return { destinationType, mode, routesByPropertyId: Object.fromEntries(entries) };
}
