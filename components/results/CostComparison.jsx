'use client';

import { useState } from 'react';
import StackedCostBar from './StackedCostBar';
import CostLegend from './CostLegend';
import UtilityEditor from './UtilityEditor';
import IconBadge from '@/components/IconBadge';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import { propertyLabel } from '@/lib/propertyLabel';

// Always-visible, comparison-wide monthly cost chart — rent, utilities, and
// every other recurring line item bundled into one bar per property (see
// lib/costEngine.js's computeMonthlyCosts, which already folds utilities in
// alongside rent and insurance as "monthly" category items).
export default function CostComparison({ comparisonId, properties, costLineItemsByPropertyId, maxMonthly, onUtilitiesUpdated }) {
  const [editingId, setEditingId] = useState(null);

  return (
    <section className="bg-cream-raised border-2 border-ink rounded-2xl p-5">
      <div className="flex items-center gap-2.5 mb-1">
        <IconBadge icon="dollar" color="zest" size={30} />
        <h2 className="font-display font-bold text-lg">Cost Comparison</h2>
      </div>
      <p className="text-sm text-ink/60 mb-4">What you may actually pay each month, rent and utilities together.</p>

      <CostLegend />

      <div className="space-y-4">
        {properties.map((property, i) => (
          <div key={property.id}>
            <div className="flex items-center justify-between gap-2 mb-1">
              <p className="text-xs font-bold text-ink/70 flex items-center gap-1.5 min-w-0">
                <span
                  className="inline-block w-3 h-3 rounded-full shrink-0 border border-ink"
                  style={{ backgroundColor: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }}
                  aria-hidden="true"
                />
                <span className="truncate">{propertyLabel(property, `Property ${i + 1}`)}</span>
              </p>
              <button
                onClick={() => setEditingId(editingId === property.id ? null : property.id)}
                className="shrink-0 text-[11px] font-bold uppercase tracking-wide border-2 border-ink px-2.5 py-1 rounded-full hover:bg-cream-raised"
              >
                {editingId === property.id ? 'Close' : 'Edit utilities'}
              </button>
            </div>
            <StackedCostBar
              items={(costLineItemsByPropertyId[property.id] ?? []).filter((it) => it.category === 'monthly')}
              maxScale={maxMonthly}
            />
            {editingId === property.id && (
              <UtilityEditor
                comparisonId={comparisonId}
                property={property}
                onSaved={onUtilitiesUpdated}
                onClose={() => setEditingId(null)}
              />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
