import { evaluateMustHaves } from '@/lib/mustHaves';

const ICON = { ok: '✅', warning: '⚠️', fail: '❌' };

// Single-property must-have check, rendered inside a PropertyCard's detail.
// Pass/fail against a stated hard requirement is a factual data point, not a
// holistic fit grade, so it keeps DESIGN.md's functional warning colors
// (unlike a fit score, which never gets color-coded by value).
export default function MustHaves({ property, profile }) {
  const { status, fails, warnings } = evaluateMustHaves(property, profile);

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <p className="text-sm font-medium text-gray-900">Must-haves</p>
        <span className="text-base" title={status}>{ICON[status]}</span>
      </div>
      {fails.length === 0 && warnings.length === 0 && (
        <p className="text-sm text-green-700">Meets your stated must-haves.</p>
      )}
      {fails.map((f) => (
        <p key={f} className="text-sm text-red-600">{f}</p>
      ))}
      {warnings.map((w) => (
        <p key={w} className="text-sm text-amber-600">{w}</p>
      ))}
    </div>
  );
}
