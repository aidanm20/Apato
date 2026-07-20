import MapView from './LifestyleMap';
import { matchAmenityCategories } from '@/lib/amenityCategories';
import { describeLifestyleFit } from '@/lib/lifestyleFit';

const VERDICT_COLOR = {
  'Strong Match': 'text-green-700',
  'Possible Match': 'text-blue-700',
  'Potential Trade-Off': 'text-amber-700',
  'Insufficient Information': 'text-gray-500',
};

function groupByCategory(rows) {
  const map = {};
  for (const row of rows ?? []) (map[row.category] ??= []).push(row);
  return map;
}

export default function LifestyleFit({ properties, profile, amenitiesByPropertyId, commuteByPropertyId }) {
  const categories = matchAmenityCategories(profile?.priorities);

  return (
    <section>
      <h2 className="text-lg font-semibold mb-1">Personalized Lifestyle Fit &amp; Map</h2>
      <p className="text-sm text-gray-500 mb-4">
        Only the things you told us matter, shown directly — no map interaction required to get the answer.
      </p>

      <div className="mb-6">
        <MapView properties={properties} profile={profile} commuteByPropertyId={commuteByPropertyId} />
      </div>

      {categories.length === 0 ? (
        <p className="text-sm text-gray-500">
          You didn&rsquo;t flag a specific lifestyle priority (like grocery access or green space) in the conversation,
          so there&rsquo;s nothing to show here yet.
        </p>
      ) : (
        <div className="space-y-6">
          {categories.map((category) => (
            <div key={category.type}>
              <p className="font-medium mb-2">{category.label}</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {properties.map((property) => {
                  const byCategory = groupByCategory(amenitiesByPropertyId[property.id]);
                  const list = byCategory[category.type];
                  const fit = describeLifestyleFit(property, list, category.label);
                  return (
                    <div key={property.id} className="border rounded-lg p-3">
                      <p className="text-sm font-medium">{property.address?.split(',')[0] ?? 'Property'}</p>
                      <p className={`text-sm font-medium ${VERDICT_COLOR[fit.verdict]}`}>{fit.verdict}</p>
                      <p className="text-xs text-gray-500">{fit.detail}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
