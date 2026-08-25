'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { PROPERTY_COLOR } from '@/lib/chartColors';

const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
let mapsLoader;

function loadGoogleMaps() {
  if (typeof window === 'undefined' || !GOOGLE_MAPS_KEY) return Promise.resolve(null);
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (mapsLoader) return mapsLoader;

  mapsLoader = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-Apato-google-maps]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google?.maps ?? null), { once: true });
      existing.addEventListener('error', reject, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_KEY)}&v=weekly`;
    script.async = true;
    script.defer = true;
    script.dataset.ApatoGoogleMaps = 'true';
    script.onload = () => resolve(window.google?.maps ?? null);
    script.onerror = reject;
    document.head.appendChild(script);
  });
  return mapsLoader;
}

function routesFor(routesByPropertyId, propertyId) {
  return (routesByPropertyId?.[propertyId] ?? []).filter((route) => route.provider === 'google_routes');
}

export default function CommuteMap({
  comparisonId,
  properties,
  profile,
  mode,
  destinationType,
  maxNearby,
  initialRoutesByPropertyId = {},
  skipFetch = false,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const overlaysRef = useRef([]);
  const [routesByPropertyId, setRoutesByPropertyId] = useState(initialRoutesByPropertyId);
  const [loading, setLoading] = useState(!skipFetch);
  const [error, setError] = useState('');
  const hasWorkDestination = profile?.commute_lat != null && profile?.commute_lng != null;
  const canRequest = destinationType !== 'work' || hasWorkDestination;
  const propertiesWithCoordinates = useMemo(
    () => properties.filter((property) => property.lat != null && property.lng != null),
    [properties],
  );

  useEffect(() => {
    if (skipFetch) return undefined;
    if (!comparisonId || !destinationType || !canRequest) return;
    let cancelled = false;
    fetch(`/api/comparisons/${comparisonId}/map-routes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, destinationType, maxNearby }),
    })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok || body.error) throw new Error(body.error || 'Could not load routes.');
        if (!cancelled) setRoutesByPropertyId(body.routesByPropertyId ?? {});
      })
      .catch(() => {
        if (!cancelled) setError('Reliable routes are unavailable right now.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [canRequest, comparisonId, mode, destinationType, maxNearby, skipFetch]);

  useEffect(() => {
    if (!GOOGLE_MAPS_KEY || !containerRef.current || propertiesWithCoordinates.length === 0 || !canRequest) return;
    let cancelled = false;
    loadGoogleMaps().then((maps) => {
      if (cancelled || !maps || !containerRef.current) return;
      const first = propertiesWithCoordinates[0];
      const map = mapRef.current ?? new maps.Map(containerRef.current, {
        center: { lat: first.lat, lng: first.lng },
        zoom: 12,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
      });
      mapRef.current = map;
      overlaysRef.current.forEach((overlay) => overlay.setMap(null));
      overlaysRef.current = [];
      const bounds = new maps.LatLngBounds();

      propertiesWithCoordinates.forEach((property, index) => {
        const color = PROPERTY_COLOR[index % PROPERTY_COLOR.length];
        const marker = new maps.Marker({
          map,
          position: { lat: property.lat, lng: property.lng },
          title: property.address ?? `Option ${String.fromCharCode(65 + index)}`,
          icon: {
            path: maps.SymbolPath.CIRCLE,
            fillColor: color,
            fillOpacity: 1,
            strokeColor: '#15161B',
            strokeWeight: 2,
            scale: 11,
          },
          label: { text: String.fromCharCode(65 + index), color: '#ffffff', fontWeight: '700' },
        });
        overlaysRef.current.push(marker);
        bounds.extend(marker.getPosition());

        routesFor(routesByPropertyId, property.id).forEach((route, routeIndex) => {
          const coordinates = route.geometry?.coordinates;
          if (Array.isArray(coordinates) && coordinates.length > 1) {
            const line = new maps.Polyline({
              map,
              path: coordinates.map(([lng, lat]) => ({ lat, lng })),
              strokeColor: color,
              strokeOpacity: routeIndex === 0 ? 0.9 : 0.55,
              strokeWeight: routeIndex === 0 ? 5 : 3,
            });
            overlaysRef.current.push(line);
            coordinates.forEach(([lng, lat]) => bounds.extend({ lat, lng }));
          }
          if (route.lat != null && route.lng != null) {
            const destinationMarker = new maps.Marker({
              map,
              position: { lat: route.lat, lng: route.lng },
              title: route.label ?? 'Destination',
            });
            overlaysRef.current.push(destinationMarker);
            bounds.extend(destinationMarker.getPosition());
          }
        });
      });

      if (!bounds.isEmpty()) map.fitBounds(bounds, 56);
    }).catch(() => {
      if (!cancelled) setError('The transit map is unavailable right now.');
    });
    return () => { cancelled = true; };
  }, [canRequest, propertiesWithCoordinates, routesByPropertyId]);

  if (!canRequest) {
    return <div className="border-2 border-dashed border-ink/35 rounded-2xl p-4 text-sm text-ink/60">Add a commute destination to compare routes.</div>;
  }

  const hasAnyRoute = propertiesWithCoordinates.some((property) => routesFor(routesByPropertyId, property.id).length > 0);
  const showMap = Boolean(GOOGLE_MAPS_KEY);

  return (
    <div className="space-y-3">
      {showMap && <div ref={containerRef} className="rounded-2xl overflow-hidden border-2 border-ink" style={{ height: 360 }} />}
      {loading && <p className="text-xs text-ink/60">Checking routes…</p>}
      {!loading && !hasAnyRoute && (
        <div className="rounded-2xl border border-ink/15 bg-cream px-4 py-3 text-sm text-ink/65">
          <span className="font-bold">Route time unavailable.</span> Rae couldn’t verify this route, so it isn’t guessing.
        </div>
      )}
      {error && hasAnyRoute && <p className="text-xs font-semibold text-coral">{error}</p>}

      {hasAnyRoute && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {propertiesWithCoordinates.map((property, index) => {
            const routes = routesFor(routesByPropertyId, property.id);
            return (
              <div key={property.id}>
                <p className="font-display font-bold text-ink flex items-center gap-1.5 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full border border-ink" style={{ backgroundColor: PROPERTY_COLOR[index % PROPERTY_COLOR.length] }} />
                  <span className="truncate">{property.address?.split(',')[0] ?? `Option ${String.fromCharCode(65 + index)}`}</span>
                </p>
                {routes.length === 0 ? <p className="text-ink/60">Route time unavailable</p> : (
                  <ul className="space-y-1.5">
                    {routes.map((route, routeIndex) => (
                      <li key={`${route.label}-${routeIndex}`}>
                        <div className="flex justify-between gap-2">
                          <span className="truncate">{route.label}</span>
                          <span className="font-extrabold shrink-0">{Math.round(route.durationMinutes)} min</span>
                        </div>
                        {route.transitLines?.length > 0 && <p className="text-ink/55">{route.transitLines.map((line) => line.name).join(' · ')}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {hasAnyRoute && <p className="text-[11px] text-ink/45">Routes and times from Google Maps.</p>}
    </div>
  );
}
