export const NYC_SEARCH_BBOX = [
  -74.25909,
  40.477399,
  -73.700272,
  40.917577,
];

export const NYC_SEARCH_PROXIMITY = [-73.9857, 40.7484];

const NYC_COUNTIES = new Set([
  'Bronx County',
  'Kings County',
  'New York County',
  'Queens County',
  'Richmond County',
]);

export function isWithinNycSearchBounds(lng, lat) {
  const [minLng, minLat, maxLng, maxLat] = NYC_SEARCH_BBOX;
  return Number.isFinite(lng)
    && Number.isFinite(lat)
    && lng >= minLng
    && lng <= maxLng
    && lat >= minLat
    && lat <= maxLat;
}

export function hasNewYorkCityContext(context = {}) {
  return context.place?.name === 'New York City'
    || NYC_COUNTIES.has(context.district?.name);
}
