'use client';

import { useState } from 'react';
import SelectDropdown from '@/components/SelectDropdown';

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
    <SelectDropdown
      value={status ?? ''}
      disabled={busy}
      onChange={handleChange}
      options={[
        { value: '', label: 'Set status', disabled: true },
        ...STATUS_OPTIONS,
      ]}
      className="min-w-40"
    />
  );
}
