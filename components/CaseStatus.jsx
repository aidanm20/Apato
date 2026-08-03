'use client';

import { useState } from 'react';

const CASE_STATUS_LABEL = {
  comparing_options: 'Comparing options',
  planning_visit: 'Planning a visit',
  applying: 'Applying or lease in progress',
  completed: 'Completed — lease signed',
  closed: 'Closed — chose another path',
};

export default function CaseStatus({ comparisonId, status, onChanged }) {
  const [busy, setBusy] = useState(false);

  async function handleChange(e) {
    const case_status = e.target.value;
    setBusy(true);
    try {
      const res = await fetch(`/api/comparisons/${comparisonId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ case_status }),
      });
      const data = await res.json();
      if (res.ok) onChanged?.(data.comparison);
    } finally {
      setBusy(false);
    }
  }

  return (
    <label className="inline-flex items-center gap-2 text-sm text-ink/70">
      <span className="text-xs font-bold uppercase tracking-wide text-ink/50">Case status</span>
      <select
        className="border-2 border-ink bg-cream-raised rounded-full px-3 py-1 text-sm font-semibold text-ink disabled:opacity-50"
        value={status ?? 'comparing_options'}
        disabled={busy}
        onChange={handleChange}
      >
        {Object.entries(CASE_STATUS_LABEL).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
