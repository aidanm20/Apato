import MapView from './LifestyleMap';
import IconBadge from '@/components/IconBadge';

// Comparison-wide lifestyle section: the map (commute lines, amenity pins),
// overlaid across all properties at once.
export default function LifestyleFit({
  comparisonId,
  properties,
  profile,
  commuteByPropertyId,
}) {
  return (
    <section className="bg-cream-raised border-2 border-ink rounded-2xl p-5">
      <div className="flex items-center gap-2.5 mb-1">
        <IconBadge icon="transit" color="coral" size={30} />
        <h2 className="font-display font-bold text-lg">Commute</h2>
      </div>
      <p className="text-sm text-ink/60 mb-4">
        Compare travel time and routes from each property to the places you need to reach.
      </p>

      <MapView
        comparisonId={comparisonId}
        properties={properties}
        profile={profile}
        commuteByPropertyId={commuteByPropertyId}
      />
    </section>
  );
}
