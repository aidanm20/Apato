import { COST_CATEGORY_COLOR, COST_CATEGORY_LABEL } from '@/lib/chartColors';

const HATCH_BG = 'repeating-linear-gradient(45deg, #c3c2b7 0, #c3c2b7 2px, transparent 2px, transparent 6px)';

// Two channels, shown as two rows: hue = what the cost is for (category),
// opacity = how sure we are of the number (confirmed vs. estimated). Kept
// separate rows rather than one combined swatch grid, since mixing a hue
// legend with an opacity legend in one row reads as more categories than
// actually exist.
export default function CostLegend() {
  return (
    <div className="mb-3 space-y-1.5">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
        {Object.entries(COST_CATEGORY_LABEL).map(([category, label]) => (
          <span key={category} className="flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-3 rounded-sm"
              style={{ backgroundColor: COST_CATEGORY_COLOR[category] }}
            />
            {label}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm bg-gray-400" />
          Confirmed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm bg-gray-400 opacity-60" />
          Estimated
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm" style={{ background: HATCH_BG, border: '1px dashed #898781' }} />
          Needs confirmation
        </span>
      </div>
    </div>
  );
}
