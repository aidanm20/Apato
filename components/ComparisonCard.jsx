const MUST_HAVE_ICON = {
  ok: '✅',
  warning: '⚠️',
  fail: '❌',
};

const CONFIDENCE_COLOR = {
  High: 'text-moss bg-moss/15',
  Medium: 'text-ink bg-zest/30',
  Low: 'text-coral bg-coral/15',
};

// Condensed, static-data-friendly version of the six results-page themes.
// Used by the read-only sample comparison; the dynamic results dashboard
// (Phase 5) will reuse this shape once cost/commute/priority-fit data is real.
export default function ComparisonCard({ property, highlight = false }) {
  const p = property;

  return (
    <div
      className={`border-2 border-ink rounded-2xl bg-cream-raised p-5 flex flex-col gap-4 ${
        highlight ? 'shadow-[var(--shadow-sticker)]' : ''
      }`}
    >
      {highlight && (
        <span className="self-start -mt-2 -mb-1 text-[10px] font-bold uppercase tracking-wide bg-zest border-2 border-ink rounded-full px-2.5 py-1">
          Best fit
        </span>
      )}
      <div>
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-lg">{p.label}</h3>
          <span title={p.mustHaveNote}>{MUST_HAVE_ICON[p.mustHaveStatus]}</span>
        </div>
        <p className="text-sm text-ink/60">{p.address}</p>
        <p className="text-xs text-ink/60 mt-1">{p.mustHaveNote}</p>
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-ink/50 mb-1">Cost Reality</p>
        <p className="text-sm">Advertised rent: <span className="font-semibold">${p.rent.toLocaleString()}</span></p>
        <p className="text-sm">Est. monthly cost: <span className="font-semibold">{p.monthlyEstimateRange}</span></p>
        <p className="text-sm">Est. move-in cash: <span className="font-semibold">{p.moveInCashRange}</span></p>
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-ink/50 mb-1">Priority Fit</p>
        <div className="flex items-center gap-2">
          <span className="text-2xl font-display font-extrabold">{p.priorityFit}</span>
          <span className="text-sm text-ink/60">/100</span>
          <span className={`ml-auto text-xs font-semibold px-2 py-0.5 rounded-full ${CONFIDENCE_COLOR[p.dataConfidence]}`}>
            {p.dataConfidence} confidence
          </span>
        </div>
        <p className="text-sm mt-1">Advantage: {p.strongestAdvantage}</p>
        <p className="text-sm">Trade-off: {p.largestTradeoff}</p>
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-ink/50 mb-1">Lifestyle</p>
        <p className="text-sm">{p.lifestyleNote}</p>
      </div>

      <div className="border-t-2 border-ink/15 pt-3">
        <p className="text-xs font-bold uppercase tracking-wide text-ink/50 mb-1">Before Applying, Confirm</p>
        <p className="text-sm">{p.topQuestion}</p>
      </div>
    </div>
  );
}
