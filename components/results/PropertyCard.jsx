'use client';

import { PROPERTY_COLOR } from '@/lib/chartColors';
import { propertyLabel } from '@/lib/propertyLabel';

function shortAddress(address) {
  const parts = String(address ?? 'Property').split(',').map((part) => part.trim()).filter(Boolean);
  return parts.slice(0, 2).join(', ') || 'Property';
}

function durationOf(commute) {
  return commute?.duration_minutes ?? commute?.durationMinutes ?? null;
}

function cleanInternalLabel(value) {
  return String(value ?? '')
    .replace(/\s*\((?:relative strength|relative weakness|strong point|worth weighing)\)\s*/gi, '')
    .trim();
}

function strengthLabel(value, commute) {
  const clean = cleanInternalLabel(value);
  const minutes = durationOf(commute);
  if (/commute|transit|travel/i.test(clean)) return minutes != null ? `${Math.round(minutes)} min commute` : null;
  if (/monthly affordability|lowest.*rent|lower.*cost|advertised rent/i.test(clean)) return 'Lower monthly cost';
  if (/move-in affordability|upfront/i.test(clean)) return 'Lower move-in cost';
  if (/space|size|sq ft/i.test(clean)) return 'More space';
  if (/pet/i.test(clean)) return 'Better pet fit';
  if (/parking/i.test(clean)) return 'Better parking fit';
  if (/laundry/i.test(clean)) return 'Better laundry setup';
  if (/\bac\b|air conditioning/i.test(clean)) return 'AC fit';
  return clean || null;
}

function tradeoffLabel(value) {
  const clean = cleanInternalLabel(value);
  if (/commute|transit|travel/i.test(clean)) return 'Longer commute';
  if (/monthly affordability|rent|monthly cost/i.test(clean)) return 'Higher monthly cost';
  if (/move-in affordability|upfront/i.test(clean)) return 'Higher move-in cost';
  if (/space|size|sq ft/i.test(clean)) return 'Less space';
  if (/pet/i.test(clean)) return 'Pet fit';
  if (/parking/i.test(clean)) return 'Parking fit';
  if (/laundry/i.test(clean)) return 'Laundry setup';
  if (/\bac\b|air conditioning/i.test(clean)) return 'AC';
  return clean || null;
}

export default function PropertyCard({
  property,
  index,
  costLineItems,
  costSummary,
  score,
  commute,
  isBestFit = false,
  rank = null,
  onSeeWhy,
  summaryStrength,
  summaryTradeoff,
  readOnly = false,
}) {
  const color = PROPERTY_COLOR[index % PROPERTY_COLOR.length];
  const optionLetter = String.fromCharCode(65 + index);
  const unknown = score?.largest_unknown
    ?? (costLineItems ?? []).find((item) => item.source === 'needs_confirmation')?.label;
  const strength = summaryStrength ?? strengthLabel(score?.strongest_advantage, commute);
  const tradeoff = summaryTradeoff ?? tradeoffLabel(score?.largest_tradeoff);
  const statusLabel = isBestFit ? 'Best fit' : rank === 2 ? 'Strong alternative' : 'Alternative';
  const title = propertyLabel(property, shortAddress(property.address));
  const photoUrl = (property.image_urls ?? [])[0] ?? null;

  return (
    <article className={`relative border-2 border-ink rounded-2xl bg-cream-raised p-5 flex flex-col h-full ${isBestFit ? 'shadow-[var(--shadow-sticker)]' : ''}`}>
      <span className={`absolute -top-3 left-4 text-[11px] font-bold uppercase tracking-wide border-2 border-ink rounded-full px-2.5 py-0.5 ${isBestFit ? 'bg-zest' : 'bg-cream'}`}>
        {statusLabel}
      </span>

      <div className="mb-4 h-32 rounded-xl border-2 border-ink overflow-hidden bg-cream shrink-0">
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-ink/30" aria-hidden="true">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M3 10.5 12 3l9 7.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        )}
      </div>

      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex items-start gap-2 min-w-0">
          <span
            className="shrink-0 w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center border-2 border-ink"
            style={{ backgroundColor: color }}
            aria-label={`Option ${optionLetter}`}
          >
            {optionLetter}
          </span>
          <h2 className="font-display font-extrabold text-lg leading-tight text-ink truncate min-w-0" title={title}>
            {title}
          </h2>
        </div>
        {score && (
          <p className="font-display font-extrabold text-3xl text-ink leading-none shrink-0">
            {score.overall_score}<span className="text-sm font-sans font-normal text-ink/55">/100</span>
          </p>
        )}
      </div>

      <dl className="space-y-2 text-sm mb-4">
        <div className="flex gap-2">
          <dt className="font-bold text-ink/50 shrink-0">{isBestFit ? 'Why it leads:' : 'Best for:'}</dt>
          <dd className="font-semibold text-ink">{strength ?? (isBestFit ? 'Best overall match' : 'A different balance of priorities')}</dd>
        </div>
        {tradeoff && (
          <div className="flex gap-2">
            <dt className="font-bold text-ink/50 shrink-0">Trade-off:</dt>
            <dd className="font-semibold text-ink">{tradeoff}</dd>
          </div>
        )}
        {unknown && (
          <div className="flex gap-2">
            <dt className="font-bold text-ink/50 shrink-0">Still unclear:</dt>
            <dd className="font-semibold text-coral">{unknown}</dd>
          </div>
        )}
      </dl>

      {costSummary && (
        <p className="text-sm font-semibold text-ink/70 mt-auto mb-3">
          {costSummary.hasCostShare ? 'Est. your share ' : 'Est. '}${Math.round(costSummary.monthlyMin)?.toLocaleString()}{(costLineItems ?? []).some((item) => item.category === 'monthly' && item.source === 'needs_confirmation')
            ? '+'
            : costSummary.monthlyMax != null && costSummary.monthlyMax !== costSummary.monthlyMin
              ? `–$${costSummary.monthlyMax.toLocaleString()}`
              : ''}/mo
        </p>
      )}

      {!readOnly && onSeeWhy && (
        <button
          type="button"
          onClick={onSeeWhy}
          className="self-start text-sm font-bold text-ink underline decoration-2 underline-offset-4 hover:text-signal"
        >
          See why ↓
        </button>
      )}
    </article>
  );
}
