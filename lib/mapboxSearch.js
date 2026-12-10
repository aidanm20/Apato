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

// Searches anywhere. `near` ({ lat, lng }, usually the first listing) only
// ranks nearby results first, so "Penn Station" finds the one by your listings.
export async function suggestLocations(query, sessionToken, near = null) {
  const params = searchParams(sessionToken);
  params.set('q', query);
  params.set('limit', '5');
  if (Number.isFinite(near?.lng) && Number.isFinite(near?.lat)) {
    params.set('proximity', `${near.lng},${near.lat}`);
  }
  params.set('types', 'poi,address,street,neighborhood,locality,place');

  const response = await fetch(`${SEARCH_BOX_BASE_URL}/suggest?${params}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Mapbox location suggestions failed (${response.status}).`);
  const data = await response.json();

  return (data.suggestions ?? [])
    .slice(0, 5)
    .map((suggestion) => ({
      mapboxId: suggestion.mapbox_id,
      name: suggestion.name_preferred || suggestion.name,
      description: suggestionLabel(suggestion),
    }))
    .filter((suggestion) => suggestion.mapboxId && suggestion.name);
}

export async function retrieveLocation(mapboxId, sessionToken) {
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
  if (!feature || !Number.isFinite(lng) || !Number.isFinite(lat)) {
    throw new Error('Could not find that place. Try another result.');
  }

  const name = properties.name_preferred || properties.name;
  const address = properties.full_address
    || [name, properties.place_formatted].filter(Boolean).join(', ');

  return { address, name, lat, lng, mapboxId };
}
