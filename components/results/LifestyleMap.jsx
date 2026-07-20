'use client';

import { useEffect, useRef } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { PROPERTY_COLOR } from '@/lib/chartColors';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

export default function MapView({ properties, profile, commuteByPropertyId }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    if (!MAPBOX_TOKEN || !containerRef.current || mapRef.current) return;

    const points = properties.filter((p) => p.lat != null && p.lng != null);
    if (points.length === 0) return;

    mapboxgl.accessToken = MAPBOX_TOKEN;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/light-v11',
      center: [points[0].lng, points[0].lat],
      zoom: 12,
    });
    mapRef.current = map;

    map.on('load', () => {
      const bounds = new mapboxgl.LngLatBounds();

      points.forEach((property, i) => {
        const color = PROPERTY_COLOR[i % PROPERTY_COLOR.length];
        new mapboxgl.Marker({ color })
          .setLngLat([property.lng, property.lat])
          .setPopup(new mapboxgl.Popup().setHTML(
            `<strong>${property.address ?? 'Property'}</strong>` +
            (commuteByPropertyId[property.id]
              ? `<br/>${Math.round(commuteByPropertyId[property.id].duration_minutes)} min commute`
              : '')
          ))
          .addTo(map);
        bounds.extend([property.lng, property.lat]);
      });

      if (profile?.commute_lat != null && profile?.commute_lng != null) {
        const el = document.createElement('div');
        el.style.fontSize = '20px';
        el.textContent = '📍';
        new mapboxgl.Marker({ element: el })
          .setLngLat([profile.commute_lng, profile.commute_lat])
          .setPopup(new mapboxgl.Popup().setHTML(`<strong>${profile.commute_destination_address ?? 'Destination'}</strong>`))
          .addTo(map);
        bounds.extend([profile.commute_lng, profile.commute_lat]);

        // Straight-line connector, not a routed path — we don't store route
        // geometry, only distance/duration, so this is a directional guide only.
        points.forEach((property) => {
          map.addSource(`line-${property.id}`, {
            type: 'geojson',
            data: {
              type: 'Feature',
              geometry: {
                type: 'LineString',
                coordinates: [[property.lng, property.lat], [profile.commute_lng, profile.commute_lat]],
              },
            },
          });
          map.addLayer({
            id: `line-${property.id}`,
            type: 'line',
            source: `line-${property.id}`,
            paint: { 'line-color': '#898781', 'line-width': 1.5, 'line-dasharray': [2, 2] },
          });
        });
      }

      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, { padding: 60, maxZoom: 14 });
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [properties, profile, commuteByPropertyId]);

  if (!MAPBOX_TOKEN) {
    return (
      <div className="border rounded-xl p-4 text-sm text-gray-500">
        Map unavailable (no Mapbox token configured).
      </div>
    );
  }

  const hasCoords = properties.some((p) => p.lat != null && p.lng != null);
  if (!hasCoords) {
    return (
      <div className="border rounded-xl p-4 text-sm text-gray-500">
        We couldn&rsquo;t place these properties on a map yet — addresses may need confirming.
      </div>
    );
  }

  return <div ref={containerRef} className="rounded-xl overflow-hidden border" style={{ height: 360 }} />;
}
