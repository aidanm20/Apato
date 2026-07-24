import { matchAmenityCategories } from '@/lib/amenityCategories';
import { describeLifestyleFit } from '@/lib/lifestyleFit';
import { groupByCategory } from './LifestyleFit';
import { PROPERTY_COLOR } from '@/lib/chartColors';

// Reuses the same dashed/hatched "we don't know" treatment as the cost
// charts' needs_confirmation segments, so unmeasurable distance reads the
// same way unmeasurable cost does.
const HATCH_BG = 'repeating-linear-gradient(45deg, #c3c2b7 0, #c3c2b7 2px, transparent 2px, transparent 6px)';
const MIN_SCALE_MINUTES = 10;

// Always-visible, comparison-wide walk-distance chart: one row per priority
// category, one bar per property. Magnitude only (walk minutes) — never
// color-coded by "good" or "bad", per the No-Traffic-Light Rule. Replaces
// the plain verdict text that used to sit hidden inside each property card.
export default function LifestyleProximity({ properties, profile, amenitiesByPropertyId }) {
  const categories = matchAmenityCategories(profile?.priorities);
  if (categories.length === 0) {
    return (
      <p className="text-sm text-gray-500">
        You didn&rsquo;t flag a specific lifestyle priority (like grocery access or green space) in the conversation,
        so there&rsquo;s nothing to chart here yet.
      </p>
    );
  }

  const fitsByProperty = properties.map((property) => {
    const byCategory = groupByCategory(amenitiesByPropertyId[property.id]);
    const byType = {};
    for (const category of categories) {
      byType[category.type] = describeLifestyleFit(property, byCategory[category.type], category.label);
    }
    return byType;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
        {properties.map((property, i) => (
          <span key={property.id} className="flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-3 rounded-full"
              style={{ backgroundColor: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }}
              aria-hidden="true"
            />
            {property.address?.split(',')[0] ?? `Property ${i + 1}`}
          </span>
        ))}
      </div>

      {categories.map((category) => {
        const maxWalkMin = Math.max(
          MIN_SCALE_MINUTES,
          ...fitsByProperty.map((byType) => byType[category.type]?.nearestWalkMin ?? 0),
        );

        return (
          <div key={category.type}>
            <p className="text-sm font-medium text-gray-900 mb-2">{category.label}</p>
            <div className="space-y-1.5">
              {properties.map((property, i) => {
                const fit = fitsByProperty[i][category.type];
                const hasData = fit.nearestWalkMin != null;
                const width = hasData ? Math.min(100, (fit.nearestWalkMin / maxWalkMin) * 100) : 100;

                return (
                  <div key={property.id} className="flex items-center gap-2 group relative">
                    <span
                      className="shrink-0 w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }}
                      aria-hidden="true"
                    />
                    <div className="flex-1 h-3 rounded-full bg-gray-100 overflow-hidden">
                      {hasData ? (
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${width}%`, backgroundColor: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }}
                        />
                      ) : (
                        <div className="h-full w-full" style={{ background: HATCH_BG }} />
                      )}
                    </div>
                    <span className="text-xs text-gray-600 w-20 shrink-0 text-right">
                      {hasData ? `${fit.nearestWalkMin} min walk` : 'No data'}
                    </span>
                    <div className="hidden group-hover:block absolute top-full left-8 mt-1 z-10 whitespace-nowrap bg-black text-white text-xs rounded px-2 py-1">
                      {fit.detail}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
