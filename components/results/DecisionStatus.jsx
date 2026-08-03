'use client';

import { useState } from 'react';

const STATUS_OPTIONS = [
  { value: 'contact_first', label: 'Contact First' },
  { value: 'apply', label: 'Apply' },
  { value: 'schedule_visit', label: 'Schedule a Visit' },
  { value: 'save', label: 'Save' },
  { value: 'reject', label: 'Reject' },
  { value: 'not_sure', label: 'Not Sure' },
];

// Single-property decision-status control, kept in a PropertyCard's header
// (always visible) rather than a separate page-level section, so the one
// action this whole page builds toward is never buried below a scroll.
export default function DecisionStatus({ comparisonId, property, status, onChanged }) {
  const [busy, setBusy] = useState(false);

  async function handleChange(nextStatus) {
    setBusy(true);
    const res = await fetch(`/api/comparisons/${comparisonId}/decision-status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId: property.id, status: nextStatus }),
    });
    setBusy(false);
    if (res.ok) onChanged?.();
  }

  return (
    <select
      className="text-xs font-semibold border-2 border-ink rounded-full px-2.5 py-1 bg-cream-raised"
      value={status ?? ''}
      disabled={busy}
      onChange={(e) => handleChange(e.target.value)}
      onClick={(e) => e.stopPropagation()}
    >
      <option value="" disabled>Set status</option>
      {STATUS_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  );
}
