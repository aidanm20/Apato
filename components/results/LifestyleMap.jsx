'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import { COMMUTE_MODES, COMMUTE_MODE_LABEL } from '@/lib/commuteModes';
import { AMENITY_CATEGORY_KEYWORDS, buildAmenityCategories } from '@/lib/amenityCategories';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

function selectClass() {
  return 'border-2 border-ink rounded-full px-3 py-1.5 text-sm font-semibold bg-cream-raised focus:outline-none focus:border-signal';
}

// Normalizes the two shapes commute rows show up in: the stored
// commute_results row (snake_case, from the results API) and the live
// scenario-preview shape (camelCase, from lib/scenarioPreview.js).
function durationOf(commute) {
  if (!commute) return null;
  return commute.duration_minutes ?? commute.durationMinutes ?? null;
}

export default function MapView({ comparisonId, properties, profile, commuteByPropertyId }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const loadedRef = useRef(false);
  const markersRef = useRef([]);
  const lineIdsRef = useRef([]);
  const cacheRef = useRef({});

  const hasWorkDestination = profile?.commute_lat != null && profile?.commute_lng != null;
  const initialMode = profile?.commute_mode || 'walk';

  const destinationOptions = useMemo(() => {
    const personalized = buildAmenityCategories(profile).map((category) => ({
      type: category.key ?? category.type,
      label: category.label,
    }));
    const defaults = AMENITY_CATEGORY_KEYWORDS.map((category) => ({ type: category.type, label: category.label }));
    const seen = new Set();
    return [
      ...(hasWorkDestination ? [{ type: 'work', label: 'Work / commute' }] : []),
      ...personalized,
      ...defaults,
    ].filter((option) => {
      if (seen.has(option.type)) return false;
      seen.add(option.type);
      return true;
    });
  }, [hasWorkDestination, profile]);

  const [mode, setMode] = useState(initialMode);
  const [destinationType, setDestinationType] = useState(hasWorkDestination ? 'work' : destinationOptions[0]?.type);
  const [maxNearby, setMaxNearby] = useState(3);
  const [fetchedRoutes, setFetchedRoutes] = useState(null);
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [routeError, setRouteError] = useState('');

  const isInitialSelection = destinationType === 'work' && mode === initialMode;

  const hasCoords = properties.some((p) => p.lat != null && p.lng != null);

  // Always hit the live endpoint, even for the default work/mode selection —
  // the persisted commute_results rows only ever store distance/duration, not
  // route geometry, so a real routed line on the map requires this fetch too.
  useEffect(() => {
    if (!comparisonId || !destinationType) return;

    const cacheKey = `${destinationType}:${mode}:${maxNearby}`;
    if (cacheRef.current[cacheKey]) {
      setFetchedRoutes(cacheRef.current[cacheKey]);
      setRouteError('');
      return;
    }

    let cancelled = false;
    setLoadingRoutes(true);
    setRouteError('');

    fetch(`/api/comparisons/${comparisonId}/map-routes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, destinationType, maxNearby }),
    })
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json.error) {
          setRouteError('Could not load routes for this selection.');
          return;
        }
        cacheRef.current[cacheKey] = json;
        setFetchedRoutes(json);
      })
      .catch(() => {
        if (!cancelled) setRouteError('Could not load routes for this selection.');
      })
      .finally(() => {
        if (!cancelled) setLoadingRoutes(false);
      });

    return () => { cancelled = true; };
  }, [comparisonId, mode, destinationType, maxNearby]);

  // Routes actually rendered: the live-fetched result (has real route
  // geometry) for the current mode/destination/count combination, falling
  // back to the profile's saved work-commute duration (no geometry yet) only
  // while that first fetch is still in flight, so the panel isn't blank.
  const fallbackWorkRoutes = useMemo(() => {
    const map = {};
    for (const property of properties) {
      const commute = commuteByPropertyId?.[property.id];
      map[property.id] = commute && hasWorkDestination
        ? [{
            label: profile.commute_destination_address ?? 'Work',
            lat: profile.commute_lat,
            lng: profile.commute_lng,
            durationMinutes: durationOf(commute),
            isEstimate: mode === 'transit',
            geometry: null,
          }]
        : [];
    }
    return map;
  }, [properties, commuteByPropertyId, profile, hasWorkDestination, mode]);

  const routesByPropertyId = useMemo(() => {
    if (fetchedRoutes) return fetchedRoutes.routesByPropertyId ?? {};
    if (isInitialSelection) return fallbackWorkRoutes;
    return {};
  }, [fetchedRoutes, isInitialSelection, fallbackWorkRoutes]);

  // Create the map once, only when coordinates first become available.
  // Deliberately NOT keyed on properties/profile/routesByPropertyId — those
  // get new object/array references on every page data reload (answering a
  // question, setting a decision status), which was tearing down and
  // rebuilding the entire Mapbox instance on every such interaction —
  // a full visible flash, not a subtle re-render. Data updates are instead
  // applied in place by the effect below.
  useEffect(() => {
    if (!MAPBOX_TOKEN || !hasCoords || !containerRef.current || mapRef.current) return;

    const points = properties.filter((p) => p.lat != null && p.lng != null);

    mapboxgl.accessToken = MAPBOX_TOKEN;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/light-v11',
      center: [points[0].lng, points[0].lat],
      zoom: 12,
    });
    mapRef.current = map;

    map.on('load', () => {
      loadedRef.current = true;
      renderMarkers();
    });

    return () => {
      map.remove();
      mapRef.current = null;
      loadedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasCoords]);

  function clearMarkers() {
    const map = mapRef.current;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    if (map) {
      lineIdsRef.current.forEach((id) => {
        if (map.getLayer(id)) map.removeLayer(id);
        if (map.getSource(id)) map.removeSource(id);
      });
    }
    lineIdsRef.current = [];
  }

  function renderMarkers() {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;

    clearMarkers();

    const points = properties.filter((p) => p.lat != null && p.lng != null);
    if (points.length === 0) return;

    const bounds = new mapboxgl.LngLatBounds();

    function addLine(property, dest, color, id) {
      // Prefer the real routed path (from Mapbox Directions geometry); fall
      // back to a dashed straight-line guide only if geometry is unavailable
      // (e.g. a Directions request failed for that leg).
      const routeCoords = dest.geometry?.coordinates;
      const isRouted = Array.isArray(routeCoords) && routeCoords.length > 1;
      const coordinates = isRouted
        ? routeCoords
        : [[property.lng, property.lat], [dest.lng, dest.lat]];

      map.addSource(id, {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates },
        },
      });
      map.addLayer({
        id,
        type: 'line',
        source: id,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: isRouted
          ? { 'line-color': color, 'line-width': 3 }
          : { 'line-color': color, 'line-width': 1.5, 'line-dasharray': [2, 2] },
      });
      lineIdsRef.current.push(id);
    }

    points.forEach((property, i) => {
      const color = PROPERTY_COLOR[i % PROPERTY_COLOR.length];
      const marker = new mapboxgl.Marker({ color })
        .setLngLat([property.lng, property.lat])
        .setPopup(new mapboxgl.Popup().setHTML(`<strong>${property.address ?? 'Property'}</strong>`))
        .addTo(map);
      markersRef.current.push(marker);
      bounds.extend([property.lng, property.lat]);
    });

    if (destinationType === 'work' && hasWorkDestination) {
      // Straight-line connector, not a routed path — we don't store route
      // geometry, only distance/duration, so this is a directional guide only.
      const el = document.createElement('div');
      el.style.fontSize = '20px';
      el.textContent = '📍';
      const destMarker = new mapboxgl.Marker({ element: el })
        .setLngLat([profile.commute_lng, profile.commute_lat])
        .setPopup(new mapboxgl.Popup().setHTML(`<strong>${profile.commute_destination_address ?? 'Destination'}</strong>`))
        .addTo(map);
      markersRef.current.push(destMarker);
      bounds.extend([profile.commute_lng, profile.commute_lat]);

      points.forEach((property, i) => {
        const route = routesByPropertyId[property.id]?.[0];
        if (!route) return;
        const color = PROPERTY_COLOR[i % PROPERTY_COLOR.length];
        addLine(property, route, color, `line-${property.id}-work`);
      });
    } else {
      points.forEach((property, i) => {
        const color = PROPERTY_COLOR[i % PROPERTY_COLOR.length];
        const routes = routesByPropertyId[property.id] ?? [];

        routes.forEach((route, rank) => {
          if (route.lat == null || route.lng == null) return;

          const el = document.createElement('div');
          el.style.cssText = `width:16px;height:16px;border-radius:9999px;background:${color};color:#fff;font-size:9px;font-weight:600;display:flex;align-items:center;justify-content:center;border:1.5px solid white;box-shadow:0 0 0 1px rgba(0,0,0,0.15);`;
          el.textContent = String(rank + 1);

          const poiMarker = new mapboxgl.Marker({ element: el })
            .setLngLat([route.lng, route.lat])
            .setPopup(new mapboxgl.Popup().setHTML(
              `<strong>${route.label ?? 'Nearby'}</strong>` +
              (route.durationMinutes != null ? `<br/>${Math.round(route.durationMinutes)} min` : '')
            ))
            .addTo(map);
          markersRef.current.push(poiMarker);
          bounds.extend([route.lng, route.lat]);

          addLine(property, route, color, `line-${property.id}-${rank}`);
        });
      });
    }

    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, { padding: 60, maxZoom: 14 });
    }
  }

  // Update markers/lines in place whenever the underlying data actually
  // changes, without tearing down the map instance itself.
  useEffect(() => {
    renderMarkers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [properties, profile, destinationType, routesByPropertyId]);

  if (!MAPBOX_TOKEN) {
    return (
      <div className="border-2 border-dashed border-ink/40 rounded-2xl p-4 text-sm text-ink/60">
        Map unavailable (no Mapbox token configured).
      </div>
    );
  }

  if (!hasCoords) {
    return (
      <div className="border-2 border-dashed border-ink/40 rounded-2xl p-4 text-sm text-ink/60">
        We couldn&rsquo;t place these properties on a map yet — addresses may need confirming.
      </div>
    );
  }

  const anyEstimate = properties.some((p) => routesByPropertyId[p.id]?.some((r) => r.isEstimate));
  const activeLabel = destinationOptions.find((d) => d.type === destinationType)?.label ?? '';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs uppercase tracking-wide text-ink/60 font-bold mb-1">
            Travel mode
          </label>
          <select className={selectClass()} value={mode} onChange={(e) => setMode(e.target.value)}>
            {COMMUTE_MODES.map((m) => (
              <option key={m} value={m}>{COMMUTE_MODE_LABEL[m]}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs uppercase tracking-wide text-ink/60 font-bold mb-1">
            Show routes to
          </label>
          <select
            className={selectClass()}
            value={destinationType}
            onChange={(e) => setDestinationType(e.target.value)}
          >
            {destinationOptions.map((d) => (
              <option key={d.type} value={d.type}>{d.label}</option>
            ))}
          </select>
        </div>
        {destinationType !== 'work' && (
          <div>
            <label className="block text-xs uppercase tracking-wide text-ink/60 font-bold mb-1">
              Nearby places to show: {maxNearby}
            </label>
            <input
              type="range"
              min={1}
              max={6}
              step={1}
              value={maxNearby}
              onChange={(e) => setMaxNearby(Number(e.target.value))}
              className="w-36 accent-signal align-middle"
            />
          </div>
        )}
        {loadingRoutes && <span className="text-xs text-ink/60 pb-2">Updating routes…</span>}
      </div>

      {routeError && <p className="text-xs text-coral">{routeError}</p>}

      <div ref={containerRef} className="rounded-2xl overflow-hidden border-2 border-ink" style={{ height: 360 }} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
        {properties.filter((p) => p.lat != null && p.lng != null).map((property, i) => {
          const routes = routesByPropertyId[property.id] ?? [];
          return (
            <div key={property.id}>
              <div className="flex items-center gap-1.5 font-display font-bold text-ink mb-1">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0 border border-ink"
                  style={{ backgroundColor: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }}
                  aria-hidden="true"
                />
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${
                    property.lat != null && property.lng != null
                      ? `${property.lat},${property.lng}`
                      : encodeURIComponent(property.address ?? '')
                  }`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate underline decoration-dotted hover:text-signal"
                  title="Open in Google Maps"
                >
                  {property.address?.split(',')[0] ?? `Property ${i + 1}`}
                </a>
              </div>
              {routes.length === 0 ? (
                <p className="text-ink/60">
                  {destinationType === 'work' && !hasWorkDestination
                    ? 'No work destination set.'
                    : `No ${activeLabel.toLowerCase()} found nearby.`}
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {routes.map((route, idx) => (
                    <li key={idx} className="flex justify-between gap-2 text-ink/70">
                      <span className="truncate">
                        {destinationType === 'work' ? route.label : `${idx + 1}. ${route.label}`}
                      </span>
                      <span className="shrink-0">
                        {route.durationMinutes != null ? `${Math.round(route.durationMinutes)} min` : '—'}
                        {route.isEstimate ? '*' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {anyEstimate && (
        <p className="text-[11px] text-ink/65">
          *Transit time estimated using driving time — Mapbox does not provide a transit profile.
        </p>
      )}
    </div>
  );
}
