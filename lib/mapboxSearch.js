import {
  NYC_SEARCH_BBOX,
  NYC_SEARCH_PROXIMITY,
  hasNewYorkCityContext,
  isWithinNycSearchBounds,
} from '@/lib/locationSearchConfig';

const MAPBOX_TOKEN = process.env.MAPBOX_TOKEN;
const SEARCH_BOX_BASE_URL = 'https://api.mapbox.com/search/searchbox/v1';

function requireToken() {
  if (!MAPBOX_TOKEN) throw new Error('MAPBOX_TOKEN is not configured.');
  return MAPBOX_TOKEN;
}

function searchParams(sessionToken) {
  return new URLSearchParams({
    access_token: requireToken(),
    session_token: sessionToken,
    language: 'en',
  });
}

function suggestionLabel(suggestion) {
  const name = suggestion.name_preferred || suggestion.name;
  const context = suggestion.place_formatted || suggestion.full_address;
  if (!context || context.toLowerCase().startsWith(String(name).toLowerCase())) return context || name;
  return `${name}, ${context}`;
}

export async function suggestNycLocations(query, sessionToken) {
  const params = searchParams(sessionToken);
  params.set('q', query);
  // Ask for extra candidates because the rectangular bbox also contains small
  // parts of New Jersey, Westchester, and Nassau; those are filtered below.
  params.set('limit', '10');
  params.set('country', 'US');
  params.set('bbox', NYC_SEARCH_BBOX.join(','));
  params.set('proximity', NYC_SEARCH_PROXIMITY.join(','));
  params.set('types', 'poi,address,street,neighborhood,locality');

  const response = await fetch(`${SEARCH_BOX_BASE_URL}/suggest?${params}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Mapbox location suggestions failed (${response.status}).`);
  const data = await response.json();

  return (data.suggestions ?? [])
    .filter((suggestion) => hasNewYorkCityContext(suggestion.context))
    .slice(0, 5)
    .map((suggestion) => ({
      mapboxId: suggestion.mapbox_id,
      name: suggestion.name_preferred || suggestion.name,
      description: suggestionLabel(suggestion),
    }))
    .filter((suggestion) => suggestion.mapboxId && suggestion.name);
}

export async function retrieveNycLocation(mapboxId, sessionToken) {
  const params = searchParams(sessionToken);
  const response = await fetch(
    `${SEARCH_BOX_BASE_URL}/retrieve/${encodeURIComponent(mapboxId)}?${params}`,
    { cache: 'no-store' },
  );
  if (!response.ok) throw new Error(`Mapbox location retrieval failed (${response.status}).`);
  const data = await response.json();
  const feature = data.features?.[0];
  const [lng, lat] = feature?.geometry?.coordinates ?? [];

  const properties = feature?.properties ?? {};
  if (
    !feature
    || !isWithinNycSearchBounds(lng, lat)
    || !hasNewYorkCityContext(properties.context)
  ) {
    throw new Error('Please choose a destination within New York City.');
  }

  const name = properties.name_preferred || properties.name;
  const address = properties.full_address
    || [name, properties.place_formatted].filter(Boolean).join(', ');

  return { address, name, lat, lng, mapboxId };
}
