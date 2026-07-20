import { evaluateMustHaves } from '@/lib/mustHaves';

const ICON = { ok: '✅', warning: '⚠️', fail: '❌' };

export default function MustHaves({ properties, profile }) {
  return (
    <section>
      <h2 className="text-lg font-semibold mb-1">Must-Haves &amp; Basic Evaluation</h2>
      <p className="text-sm text-gray-500 mb-4">Which properties already fail to meet your basic requirements?</p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {properties.map((property) => {
          const { status, fails, warnings } = evaluateMustHaves(property, profile);
          return (
            <div key={property.id} className="border rounded-xl p-4">
              <div className="flex items-center justify-between mb-1">
                <p className="font-semibold">{property.address ?? 'Property'}</p>
                <span className="text-xl" title={status}>{ICON[status]}</span>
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
        })}
      </div>
    </section>
  );
}
