import { evaluateMustHaves } from '@/lib/mustHaves';

const STATUS_STYLE = {
  ok: 'bg-moss text-white',
  warning: 'bg-zest text-ink',
  fail: 'bg-coral text-white',
};
const STATUS_GLYPH = { ok: '✓', warning: '!', fail: '×' };

// Single-property must-have check, rendered inside a PropertyCard's detail.
// Pass/fail against a stated hard requirement is a factual data point, not a
// holistic fit grade, so it keeps DESIGN.md's functional warning colors
// (unlike a fit score, which never gets color-coded by value).
export default function MustHaves({ property, profile }) {
  const { status, fails, warnings } = evaluateMustHaves(property, profile);

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <p className="font-display font-bold text-ink">Must-haves</p>
        <span
          className={`w-5 h-5 rounded-full border-2 border-ink flex items-center justify-center text-xs font-bold ${STATUS_STYLE[status]}`}
          title={status}
        >
          {STATUS_GLYPH[status]}
        </span>
      </div>
      {fails.length === 0 && warnings.length === 0 && (
        <p className="text-sm text-moss font-semibold">No confirmed conflicts with your requirements.</p>
      )}
      {fails.map((f) => (
        <p key={f} className="text-sm text-coral font-semibold">{f}</p>
      ))}
      {warnings.map((w) => (
        <p key={w} className="text-sm text-ink">{w}</p>
      ))}
    </div>
  );
}
