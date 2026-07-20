import StackedCostBar from './StackedCostBar';
import MoveInCashBar from './MoveInCashBar';
import CostLegend from './CostLegend';
import { PROPERTY_COLOR } from '@/lib/chartColors';

export default function CostReality({ properties, costLineItemsByPropertyId, costSummaryByPropertyId }) {
  const maxMonthly = Math.max(
    1,
    ...properties.map((p) => costSummaryByPropertyId[p.id]?.monthlyMax ?? 0)
  );
  const maxMoveIn = Math.max(
    1,
    ...properties.map((p) => costSummaryByPropertyId[p.id]?.moveInMax ?? 0)
  );

  return (
    <section>
      <h2 className="text-lg font-semibold mb-1">Cost Reality</h2>
      <p className="text-sm text-gray-500 mb-4">What you may actually pay each month — and to move in.</p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {properties.map((property) => {
          const summary = costSummaryByPropertyId[property.id] ?? {};
          const items = costLineItemsByPropertyId[property.id] ?? [];
          const biggestUnknown = items.find((i) => i.source === 'needs_confirmation');

          return (
            <div key={property.id} className="border rounded-xl p-4">
              <p className="font-semibold mb-2">{property.address ?? 'Property'}</p>
              <p className="text-sm">Advertised rent: <span className="font-medium">${property.rent?.toLocaleString() ?? 'unknown'}</span></p>
              <p className="text-sm">Est. monthly: <span className="font-medium">${summary.monthlyMin?.toLocaleString()}–${summary.monthlyMax?.toLocaleString()}</span></p>
              <p className="text-sm">Est. move-in cash: <span className="font-medium">${summary.moveInMin?.toLocaleString()}–${summary.moveInMax?.toLocaleString()}</span></p>
              {biggestUnknown && (
                <p className="text-xs text-amber-600 mt-1">Biggest unknown: {biggestUnknown.label}</p>
              )}
            </div>
          );
        })}
      </div>

      <CostLegend />

      <div className="mb-8">
        <p className="text-sm font-medium mb-2">Monthly cost</p>
        <div className="space-y-3">
          {properties.map((property, i) => (
            <div key={property.id}>
              <p className="text-xs text-gray-500 mb-1">{property.address ?? `Property ${i + 1}`}</p>
              <StackedCostBar
                items={(costLineItemsByPropertyId[property.id] ?? []).filter((it) => it.category === 'monthly')}
                maxScale={maxMonthly}
              />
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="text-sm font-medium mb-2">Move-in cash</p>
        <p className="text-xs text-gray-500 mb-2">
          A one-time amount needed before you move in — a different time dimension than the monthly cost above.
        </p>
        <div className="space-y-2">
          {properties.map((property, i) => {
            const summary = costSummaryByPropertyId[property.id] ?? {};
            return (
              <MoveInCashBar
                key={property.id}
                label={property.address ? property.address.split(',')[0] : `Property ${i + 1}`}
                min={summary.moveInMin ?? 0}
                max={summary.moveInMax ?? 0}
                maxScale={maxMoveIn}
                color={PROPERTY_COLOR[i % PROPERTY_COLOR.length]}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
