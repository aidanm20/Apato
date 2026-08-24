'use client';

import { useState } from 'react';
import UtilityEditor from './UtilityEditor';
import IconBadge from '@/components/IconBadge';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import { propertyLabel } from '@/lib/propertyLabel';
import { isSharedHousingCost, utilityCostBreakdown } from '@/lib/costEngine';

function money(value) {
  return value == null ? 'Unknown' : `$${Math.round(value).toLocaleString('en-US')}`;
}

function isUnknown(item) {
  return item.source === 'needs_confirmation';
}

function isRent(item) {
  const label = String(item.label ?? '');
  return /^(?:listed\s+)?rent$|monthly rent/i.test(label) && !/renter/i.test(label);
}

function isInsurance(item) {
  return /insurance/i.test(item.label ?? '');
}

function isUtility(item) {
  return /utilit|heat|hot water|water|electric|gas|internet/i.test(item.label ?? '');
}

function monthlyAmount(items, matcher, shareRatio = 1) {
  const matched = items.filter((item) => item.category === 'monthly' && matcher(item));
  const unknown = matched.some(isUnknown);
  const known = matched.filter((item) => !isUnknown(item));
  if (!matched.length) return '—';
  if (unknown && !known.length) return 'Unknown';
  const min = known.reduce((sum, item) => sum + Number(item.amount_min ?? 0) * (isSharedHousingCost(item) ? shareRatio : 1), 0);
  const max = known.reduce((sum, item) => sum + Number(item.amount_max ?? item.amount_min ?? 0) * (isSharedHousingCost(item) ? shareRatio : 1), 0);
  return min === max ? money(min) : `${money(min)}–${money(max)}`;
}

function utilityAmount(breakdown) {
  if (breakdown.hasPaid) {
    return breakdown.paidMin === breakdown.paidMax
      ? money(breakdown.paidMin)
      : `${money(breakdown.paidMin)}–${money(breakdown.paidMax)}`;
  }
  if (breakdown.includedLabels.length) return 'Included';
  return breakdown.hasUnknown ? 'Not confirmed' : '—';
}

function naturalList(items) {
  if (items.length < 2) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} & ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} & ${items.at(-1)}`;
}

function CostLine({ label, value, warning = false }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
      <dt className={warning ? 'font-semibold text-coral' : 'text-ink/60'}>{label}</dt>
      <dd className="font-bold text-right">{value}</dd>
    </div>
  );
}

export default function CostComparison({
  comparisonId,
  properties,
  costLineItemsByPropertyId,
  costSummaryByPropertyId,
  insights,
  onUtilitiesUpdated,
  editingPropertyId: controlledEditingId,
  onEditingPropertyChange,
  readOnly = false,
}) {
  const [localEditingId, setLocalEditingId] = useState(null);
  const editingId = controlledEditingId === undefined ? localEditingId : controlledEditingId;
  const setEditingId = onEditingPropertyChange ?? setLocalEditingId;
  const cost = insights?.costInsight;

  return (
    <section id="cost-comparison" className="relative mt-4 scroll-mt-10 bg-cream-raised border-2 border-ink rounded-2xl px-5 pb-5 pt-5">
      <IconBadge icon="dollar" color="zest" size={64} sticker className="absolute -top-5 left-5 rotate-3" />
      <div className="flex items-center min-h-9 pl-[4.5rem] mb-1">
        <h2 className="font-display font-bold text-xl">What you&rsquo;d actually pay</h2>
      </div>
      <p className="text-sm text-ink/60 mb-5">Estimated monthly cost, including anything we know about utilities and required extras.</p>

      {properties.length > 1 && cost?.monthlyDifference != null && cost.monthlyDifference >= 25 && (
        <div className="mb-5 rounded-2xl border-2 border-ink bg-cream px-4 py-3 text-center">
          <p className="font-display font-extrabold text-xl">
            {cost.cheapestLabel} currently saves at least {money(cost.monthlyDifference)}/month
          </p>
          <p className="text-sm text-ink/60">
            {cost.rangesOverlap ? `${cost.cheapestLabel} is likely cheaper, but the ranges overlap.` : `About ${money(cost.annualDifference)}/year.`}
          </p>
        </div>
      )}

      <div className={`grid grid-cols-1 gap-4 ${properties.length >= 3 ? 'md:grid-cols-3' : properties.length === 2 ? 'md:grid-cols-2' : 'max-w-md'}`}>
        {properties.map((property, index) => {
          const items = costLineItemsByPropertyId[property.id] ?? [];
          const summary = costSummaryByPropertyId[property.id];
          const shareRatio = summary?.hasCostShare ? Number(summary.sharePercent) / 100 : 1;
          const utilities = utilityCostBreakdown(items, shareRatio);
          const utilitiesUnknown = utilities.hasUnknown;
          const requiredMatcher = (item) => !isRent(item) && !isInsurance(item) && !isUtility(item);
          const total = summary?.monthlyMin == null
            ? 'Unknown'
            : items.some((item) => item.category === 'monthly' && isUnknown(item))
              ? `${money(summary.monthlyMin)}+`
              : summary.monthlyMax != null && Math.round(summary.monthlyMax) !== Math.round(summary.monthlyMin)
                ? `${money(summary.monthlyMin)}–${money(summary.monthlyMax)}`
                : money(summary.monthlyMin);
          return (
            <article key={property.id} className="rounded-2xl border-2 border-ink p-4">
              <div className="flex items-center gap-2 mb-3 min-w-0">
                <span className="w-7 h-7 shrink-0 rounded-full border-2 border-ink text-white text-xs font-bold grid place-items-center" style={{ backgroundColor: PROPERTY_COLOR[index % PROPERTY_COLOR.length] }}>
                  {String.fromCharCode(65 + index)}
                </span>
                <p className="font-bold truncate">{propertyLabel(property, `Option ${String.fromCharCode(65 + index)}`)}</p>
              </div>
              <p className="font-display font-extrabold text-3xl leading-none mb-1">{total}</p>
              <p className="text-xs text-ink/50 mb-3">{summary?.hasCostShare ? `your estimated share · split between ${summary.totalPeople}` : 'per month'}</p>
              {summary?.hasCostShare && (
                <p className="mb-3 rounded-lg bg-cream px-2.5 py-2 text-xs text-ink/60">
                  Total apartment cost: {money(summary.totalMonthlyMin)}{summary.totalMonthlyMax !== summary.totalMonthlyMin ? `–${money(summary.totalMonthlyMax)}` : ''}
                </p>
              )}
              <dl className="border-t border-ink/15 pt-2">
                <CostLine label={summary?.hasCostShare ? 'Your rent share' : 'Rent'} value={monthlyAmount(items, isRent, shareRatio)} />
                <CostLine label="Insurance" value={monthlyAmount(items, isInsurance, shareRatio)} />
                <CostLine label={summary?.hasCostShare ? 'Your utilities share' : 'Utilities'} value={utilityAmount(utilities)} warning={utilitiesUnknown} />
                <CostLine label="Required extras" value={monthlyAmount(items, requiredMatcher, shareRatio)} />
              </dl>
              {utilities.includedLabels.length > 0 && (
                <p className="mt-2 text-xs font-semibold text-ink/65">
                  Included in rent: {naturalList(utilities.includedLabels)}
                </p>
              )}
              {utilitiesUnknown && (
                <p className="mt-1 text-xs text-ink/55">
                  {utilities.includedLabels.length > 0
                    ? 'Other utility costs aren’t included in this estimate yet.'
                    : 'Utilities aren’t included in this estimate.'}
                </p>
              )}
              {!readOnly && (
                <button type="button" onClick={() => setEditingId(editingId === property.id ? null : property.id)} className="mt-3 text-xs font-bold underline decoration-2 underline-offset-4">
                  {editingId === property.id ? 'Close utility editor' : 'Add utility details'}
                </button>
              )}
              {!readOnly && editingId === property.id && (
                <UtilityEditor comparisonId={comparisonId} property={property} onSaved={onUtilitiesUpdated} onClose={() => setEditingId(null)} />
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
