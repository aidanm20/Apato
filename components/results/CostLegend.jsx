import { COST_SOURCE_COLOR, COST_SOURCE_LABEL } from '@/lib/chartColors';

const HATCH_BG = 'repeating-linear-gradient(45deg, #c3c2b7 0, #c3c2b7 2px, transparent 2px, transparent 6px)';

export default function CostLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 mb-3">
      {Object.entries(COST_SOURCE_LABEL).map(([source, label]) => (
        <span key={source} className="flex items-center gap-1.5">
          <span
            className="inline-block w-3 h-3 rounded-sm"
            style={{
              backgroundColor: COST_SOURCE_COLOR[source] ?? undefined,
              background: COST_SOURCE_COLOR[source] ? undefined : HATCH_BG,
              border: COST_SOURCE_COLOR[source] ? undefined : '1px dashed #898781',
            }}
          />
          {label}
        </span>
      ))}
    </div>
  );
}
