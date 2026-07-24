import MapView from './LifestyleMap';
import LifestyleProximity from './LifestyleProximity';

// Shared by this file's proximity chart and PropertyCard's (removed) old
// per-property lifestyle text — kept exported since LifestyleProximity still
// needs it to bucket raw amenity rows by category.
export function groupByCategory(rows) {
  const map = {};
  for (const row of rows ?? []) (map[row.category] ??= []).push(row);
  return map;
}

// Comparison-wide lifestyle section: the map (commute lines, amenity pins)
// and the walk-distance chart both only make sense overlaid across all
// properties at once, so both stay page-level.
export default function LifestyleFit({ properties, profile, amenitiesByPropertyId, commuteByPropertyId }) {
  return (
    <section>
      <h2 className="text-lg font-semibold mb-1">Lifestyle &amp; Commute</h2>
      <p className="text-sm text-gray-500 mb-4">
        How each property sits relative to where you need to be, and what&rsquo;s actually nearby.
      </p>

      <div className="mb-6">
        <MapView properties={properties} profile={profile} commuteByPropertyId={commuteByPropertyId} />
      </div>

      <LifestyleProximity properties={properties} profile={profile} amenitiesByPropertyId={amenitiesByPropertyId} />
    </section>
  );
}
