import { PROPERTY_COLOR } from '@/lib/chartColors';

// Homepage-sized preview of the same summary users see at the top of the
// full results page. The full sample uses the real result components below
// the fold; this card only needs to make the comparison legible at a glance.
export default function ComparisonCard({ property, index, highlight = false }) {
  const p = property;

  return (
    <article
      className={`relative border-2 border-ink rounded-2xl bg-cream-raised p-5 ${
        highlight ? 'shadow-[var(--shadow-sticker)]' : ''
      }`}
    >
      {highlight && (
        <span className="absolute -top-3 left-4 text-[10px] font-bold uppercase tracking-wide bg-zest border-2 border-ink rounded-full px-2.5 py-1">
          Best fit
        </span>
      )}

      <div className="flex items-start gap-2 mb-4 min-w-0">
        <span
          className="shrink-0 w-6 h-6 rounded-full text-white text-xs font-bold flex items-center justify-center border-2 border-ink"
          style={{ backgroundColor: PROPERTY_COLOR[index % PROPERTY_COLOR.length] }}
          aria-hidden="true"
        >
          {p.id}
        </span>
        <div className="min-w-0">
          <h3 className="font-display font-bold text-base">{p.label}</h3>
          <p className="text-xs text-ink/60 truncate">{p.address}</p>
        </div>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink/70">Est. {p.monthlyEstimateRange}/mo</p>
          <p className="text-sm font-semibold text-ink mt-0.5">{p.shortAdvantage}</p>
        </div>
        <p className="text-right shrink-0 text-2xl font-display font-extrabold text-ink leading-none">
          {p.priorityFit}
          <span className="text-sm font-sans font-normal text-ink/60">/100 fit</span>
        </p>
      </div>
    </article>
  );
}
