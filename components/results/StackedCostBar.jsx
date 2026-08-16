'use client';

import { COST_CATEGORY_COLOR, COST_CATEGORY_LABEL, costCategoryFor } from '@/lib/chartColors';

const HATCH_BG = 'repeating-linear-gradient(45deg, rgba(21,22,27,0.35) 0, rgba(21,22,27,0.35) 2px, transparent 2px, transparent 6px)';
const SEGMENT_STROKE = 'inset 0 0 0 1.5px rgba(21,22,27,0.35)';
const SEGMENT_GAP = 1;

// Groups line items by category (rent / utilities / insurance / needs-based)
// into one bar segment each — several individual utility line items (heat,
// electricity, water...) sharing one category color used to render as that
// many separate, hard-to-tell-apart segments. A category reads as "confirmed"
// (opacity 1) only if every item inside it is; one estimate anywhere in the
// group makes the whole segment read as partly estimated.
function groupByCategory(items) {
  const order = [];
  const byCategory = {};
  for (const item of items) {
    const category = costCategoryFor(item.label);
    if (!byCategory[category]) {
      byCategory[category] = { category, min: 0, max: 0, allConfirmed: true, members: [] };
      order.push(category);
    }
    const bucket = byCategory[category];
    bucket.min += item.amount_min ?? 0;
    bucket.max += item.amount_max ?? 0;
    bucket.allConfirmed = bucket.allConfirmed && (item.source === 'listed' || item.source === 'included');
    bucket.members.push(item);
  }
  return order.map((c) => byCategory[c]);
}

export default function StackedCostBar({ items, maxScale }) {
  const known = items.filter((i) => i.source !== 'needs_confirmation');
  const unknown = items.filter((i) => i.source === 'needs_confirmation');
  const segments = groupByCategory(known);

  return (
    <div>
      {/* Two overlaid layers, not one: the fill needs overflow-hidden to keep
          the pill's rounded ends, but a hover tooltip positioned above a
          segment (bottom-full) would then get clipped by that same
          overflow-hidden — invisible instead of shown. The interaction/
          tooltip layer sits on top, unclipped, tracking the fill layer's
          segment geometry exactly. */}
      <div className="relative h-7">
        <div
          className="absolute inset-0 flex items-center rounded-full overflow-hidden border-2 border-ink bg-cream"
          aria-hidden="true"
        >
          {segments.map((seg, i) => {
            const width = maxScale ? ((seg.max / maxScale) * 100) : 0;
            return (
              <div
                key={seg.category}
                className="h-full"
                style={{
                  width: `${width}%`,
                  backgroundColor: COST_CATEGORY_COLOR[seg.category] ?? 'var(--color-ink)',
                  opacity: seg.allConfirmed ? 1 : 0.65,
                  marginRight: i === segments.length - 1 && unknown.length === 0 ? 0 : SEGMENT_GAP,
                  boxShadow: SEGMENT_STROKE,
                }}
              />
            );
          })}
          {unknown.length > 0 && (
            <div
              className="h-full flex-shrink-0"
              style={{ width: 28, background: HATCH_BG, boxShadow: SEGMENT_STROKE }}
            />
          )}
        </div>

        <div className="absolute inset-0 flex items-center">
          {segments.map((seg, i) => {
            const width = maxScale ? ((seg.max / maxScale) * 100) : 0;
            return (
              <div
                key={seg.category}
                className="h-full relative group"
                style={{ width: `${width}%`, marginRight: i === segments.length - 1 && unknown.length === 0 ? 0 : SEGMENT_GAP }}
              >
                <div className="hidden group-hover:block absolute bottom-full left-0 mb-1.5 z-10 whitespace-nowrap bg-ink text-white text-xs rounded-lg px-2.5 py-2">
                  <p className="font-bold mb-1">{COST_CATEGORY_LABEL[seg.category] ?? seg.category}: ${seg.min === seg.max ? seg.min : `${seg.min}–${seg.max}`}</p>
                  {seg.members.map((m, mi) => (
                    <p key={mi} className="font-normal text-white/80">
                      {m.label}: {m.amount_min === m.amount_max ? `$${m.amount_max}` : `$${m.amount_min}–$${m.amount_max}`}
                    </p>
                  ))}
                </div>
              </div>
            );
          })}
          {unknown.length > 0 && (
            <div className="h-full flex-shrink-0 group relative" style={{ width: 28 }}>
              <div className="hidden group-hover:block absolute bottom-full right-0 mb-1.5 z-10 whitespace-nowrap bg-ink text-white text-xs font-semibold rounded-lg px-2.5 py-1.5">
                {unknown.map((u) => u.label).join(', ')}: unknown — not counted in this estimate yet
              </div>
            </div>
          )}
        </div>
      </div>

      {unknown.length > 0 && (
        <div className="text-xs mt-1.5">
          <p className="font-bold text-ink/70">{unknown.map((u) => u.label).join(', ')}: unknown</p>
          <p className="text-ink/55">Not counted in this estimate yet.</p>
        </div>
      )}
    </div>
  );
}
