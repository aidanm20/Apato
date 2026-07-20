const MUST_HAVE_ICON = {
  ok: '✅',
  warning: '⚠️',
  fail: '❌',
};

const CONFIDENCE_COLOR = {
  High: 'text-green-700 bg-green-50',
  Medium: 'text-amber-700 bg-amber-50',
  Low: 'text-red-700 bg-red-50',
};

// Condensed, static-data-friendly version of the six results-page themes.
// Used by the read-only sample comparison; the dynamic results dashboard
// (Phase 5) will reuse this shape once cost/commute/priority-fit data is real.
export default function ComparisonCard({ property }) {
  const p = property;

  return (
    <div className="border rounded-xl p-5 flex flex-col gap-4">
      <div>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">{p.label}</h3>
          <span title={p.mustHaveNote}>{MUST_HAVE_ICON[p.mustHaveStatus]}</span>
        </div>
        <p className="text-sm text-gray-500">{p.address}</p>
        <p className="text-xs text-gray-500 mt-1">{p.mustHaveNote}</p>
      </div>

      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500 mb-1">Cost Reality</p>
        <p className="text-sm">Advertised rent: <span className="font-medium">${p.rent.toLocaleString()}</span></p>
        <p className="text-sm">Est. monthly cost: <span className="font-medium">{p.monthlyEstimateRange}</span></p>
        <p className="text-sm">Est. move-in cash: <span className="font-medium">{p.moveInCashRange}</span></p>
      </div>

      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500 mb-1">Priority Fit</p>
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold">{p.priorityFit}</span>
          <span className="text-sm text-gray-500">/100</span>
          <span className={`ml-auto text-xs px-2 py-0.5 rounded-full ${CONFIDENCE_COLOR[p.dataConfidence]}`}>
            {p.dataConfidence} confidence
          </span>
        </div>
        <p className="text-sm mt-1">Advantage: {p.strongestAdvantage}</p>
        <p className="text-sm">Trade-off: {p.largestTradeoff}</p>
      </div>

      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500 mb-1">Lifestyle</p>
        <p className="text-sm">{p.lifestyleNote}</p>
      </div>

      <div className="border-t pt-3">
        <p className="text-xs uppercase tracking-wide text-gray-500 mb-1">Before Applying, Confirm</p>
        <p className="text-sm">{p.topQuestion}</p>
      </div>
    </div>
  );
}
