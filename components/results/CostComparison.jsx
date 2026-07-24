import StackedCostBar from './StackedCostBar';
import CostLegend from './CostLegend';
import { PROPERTY_COLOR } from '@/lib/chartColors';

// Always-visible, comparison-wide monthly cost chart — rent, utilities, and
// every other recurring line item bundled into one bar per property (see
// lib/costEngine.js's computeMonthlyCosts, which already folds utilities in
// alongside rent and insurance as "monthly" category items).
export default function CostComparison({ properties, costLineItemsByPropertyId, maxMonthly }) {
  return (
    <section>
      <h2 className="text-lg font-semibold mb-1">Cost Comparison</h2>
      <p className="text-sm text-gray-500 mb-4">What you may actually pay each month, rent and utilities together.</p>

      <CostLegend />

      <div className="space-y-3">
        {properties.map((property, i) => (
          <div key={property.id}>
            <p className="text-xs text-gray-500 mb-1 flex items-center gap-1.5">
              <span
                className="inline-block w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }}
                aria-hidden="true"
              />
              {property.address ?? `Property ${i + 1}`}
            </p>
            <StackedCostBar
              items={(costLineItemsByPropertyId[property.id] ?? []).filter((it) => it.category === 'monthly')}
              maxScale={maxMonthly}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
