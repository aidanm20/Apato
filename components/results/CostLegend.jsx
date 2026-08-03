import { COST_CATEGORY_COLOR, COST_CATEGORY_LABEL } from '@/lib/chartColors';

const HATCH_BG = 'repeating-linear-gradient(45deg, rgba(21,22,27,0.35) 0, rgba(21,22,27,0.35) 2px, transparent 2px, transparent 6px)';

// Two channels, shown as two rows: hue = what the cost is for (category),
// opacity = how sure we are of the number (confirmed vs. estimated). Kept
// separate rows rather than one combined swatch grid, since mixing a hue
// legend with an opacity legend in one row reads as more categories than
// actually exist.
export default function CostLegend() {
  return (
    <div className="mb-3 space-y-1.5">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-ink/70">
        {Object.entries(COST_CATEGORY_LABEL).map(([category, label]) => (
          <span key={category} className="flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-3 rounded-full border border-ink"
              style={{ backgroundColor: COST_CATEGORY_COLOR[category] }}
            />
            {label}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-ink/60">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full border border-ink bg-ink/40" />
          Confirmed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full border border-ink bg-ink/40 opacity-60" />
          Estimated
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full border border-ink" style={{ background: HATCH_BG }} />
          Needs confirmation
        </span>
      </div>
    </div>
  );
}
