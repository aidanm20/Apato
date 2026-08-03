'use client';

import { useState } from 'react';
import { UTILITY_ESTIMATES } from '@/lib/costEngine';

function defaultFor(utility, overrides) {
  const override = overrides?.[utility];
  if (typeof override === 'number') return override;
  const { min, max } = UTILITY_ESTIMATES[utility];
  return Math.round((min + max) / 2);
}

function utilityLabel(key) {
  return key.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

// Inline "set your own number" editor for the utilities the listing didn't
// specify a cost for. Each utility ships with a default estimate (see
// lib/costEngine.js's UTILITY_ESTIMATES); this lets a renter who actually
// knows the number (a past bill, a landlord quote) replace the guess.
export default function UtilityEditor({ comparisonId, property, onSaved, onClose }) {
  const editableUtilities = Object.keys(UTILITY_ESTIMATES).filter(
    (u) => !property.utilities_included?.[u]
  );

  const [values, setValues] = useState(() =>
    Object.fromEntries(editableUtilities.map((u) => [u, defaultFor(u, property.utility_cost_overrides)]))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function update(utility, value) {
    setValues((v) => ({ ...v, [utility]: value }));
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      const overrides = { ...property.utility_cost_overrides };
      for (const [utility, value] of Object.entries(values)) {
        const n = Number(value);
        if (Number.isFinite(n) && n >= 0) overrides[utility] = n;
      }
      const res = await fetch(`/api/comparisons/${comparisonId}/properties/${property.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ utility_cost_overrides: overrides }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (editableUtilities.length === 0) {
    return (
      <div className="mt-2 bg-cream border-2 border-ink rounded-2xl p-3.5 text-sm text-ink/70">
        Every utility here is already marked included — nothing to price.
      </div>
    );
  }

  return (
    <div className="mt-2 bg-cream border-2 border-ink rounded-2xl p-3.5">
      <p className="text-xs font-bold uppercase tracking-wide text-ink/50 mb-2.5">
        Your utility estimates
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-3">
        {editableUtilities.map((utility) => (
          <label key={utility} className="text-xs font-semibold text-ink/70">
            {utilityLabel(utility)}
            <div className="flex items-center gap-1 mt-0.5 border-2 border-ink bg-cream-raised rounded-full px-2.5 py-1.5 focus-within:border-signal">
              <span className="text-ink/50">$</span>
              <input
                type="number"
                min="0"
                className="w-full bg-transparent text-sm font-bold text-ink focus:outline-none"
                value={values[utility]}
                onChange={(e) => update(utility, e.target.value)}
              />
            </div>
          </label>
        ))}
      </div>

      {error && <p className="text-xs text-coral font-semibold mb-2">{error}</p>}

      <div className="flex items-center gap-2">
        <button
          onClick={handleSave}
          disabled={saving}
          className="bg-zest text-ink border-2 border-ink font-bold text-xs px-4 py-1.5 rounded-full shadow-[var(--shadow-sticker-sm)] hover:opacity-90 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save estimates'}
        </button>
        <button onClick={onClose} className="text-xs font-semibold text-ink/60 hover:underline">
          Cancel
        </button>
      </div>
    </div>
  );
}
