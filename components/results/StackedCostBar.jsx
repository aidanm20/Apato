'use client';

import { COST_CATEGORY_COLOR, COST_SOURCE_LABEL, COST_SOURCE_OPACITY, costCategoryFor } from '@/lib/chartColors';

const HATCH_BG = 'repeating-linear-gradient(45deg, #c3c2b7 0, #c3c2b7 2px, transparent 2px, transparent 6px)';

export default function StackedCostBar({ items, maxScale }) {
  const known = items.filter((i) => i.source !== 'needs_confirmation');
  const unknown = items.filter((i) => i.source === 'needs_confirmation');

  return (
    <div>
      {/* Two overlaid layers, not one: the fill needs overflow-hidden to keep
          rounded pill corners, but a hover tooltip positioned above a segment
          (bottom-full) would then get clipped by that same overflow-hidden —
          invisible instead of shown. The interaction/tooltip layer sits on
          top, unclipped, tracking the fill layer's segment geometry exactly. */}
      <div className="relative h-7">
        <div
          className="absolute inset-0 flex items-center rounded overflow-hidden"
          style={{ background: '#f0efec' }}
          aria-hidden="true"
        >
          {known.map((item, i) => {
            const width = maxScale ? (((item.amount_max ?? 0) / maxScale) * 100) : 0;
            return (
              <div
                key={i}
                className="h-full"
                style={{
                  width: `${width}%`,
                  backgroundColor: COST_CATEGORY_COLOR[costCategoryFor(item.label)] ?? '#c3c2b7',
                  opacity: COST_SOURCE_OPACITY[item.source] ?? 1,
                  marginRight: 2,
                  borderRadius: i === 0 ? '4px 0 0 4px' : i === known.length - 1 && unknown.length === 0 ? '0 4px 4px 0' : 0,
                }}
              />
            );
          })}
          {unknown.length > 0 && (
            <div
              className="h-full flex-shrink-0"
              style={{ width: 28, background: HATCH_BG, border: '1px dashed #898781', borderRadius: '0 4px 4px 0' }}
            />
          )}
        </div>

        <div className="absolute inset-0 flex items-center">
          {known.map((item, i) => {
            const width = maxScale ? (((item.amount_max ?? 0) / maxScale) * 100) : 0;
            const hasRange = item.amount_min != null && item.amount_max != null && item.amount_min !== item.amount_max;
            return (
              <div key={i} className="h-full relative group" style={{ width: `${width}%`, marginRight: 2 }}>
                <div className="hidden group-hover:block absolute bottom-full left-0 mb-1 z-10 whitespace-nowrap bg-black text-white text-xs rounded px-2 py-1">
                  {item.label}: {hasRange ? `$${item.amount_min}–$${item.amount_max}` : `$${item.amount_max}`} ({COST_SOURCE_LABEL[item.source]})
                </div>
              </div>
            );
          })}
          {unknown.length > 0 && (
            <div className="h-full flex-shrink-0 group relative" style={{ width: 28 }}>
              <div className="hidden group-hover:block absolute bottom-full right-0 mb-1 z-10 whitespace-nowrap bg-black text-white text-xs rounded px-2 py-1">
                {unknown.map((u) => u.label).join(', ')} — not included in total, not $0
              </div>
            </div>
          )}
        </div>
      </div>

      {unknown.length > 0 && (
        <p className="text-xs text-gray-500 mt-1">
          + {unknown.map((u) => u.label).join(', ')} (not included above — unconfirmed, not $0)
        </p>
      )}
    </div>
  );
}
