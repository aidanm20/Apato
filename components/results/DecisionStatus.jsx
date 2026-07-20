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

export default function DecisionStatus({ comparisonId, properties, decisionStatusByPropertyId, onChanged }) {
  const [busy, setBusy] = useState(null);

  async function handleChange(propertyId, status) {
    setBusy(propertyId);
    const res = await fetch(`/api/comparisons/${comparisonId}/decision-status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId, status }),
    });
    setBusy(null);
    if (res.ok) onChanged?.();
  }

  return (
    <section>
      <h2 className="text-lg font-semibold mb-1">Your Decision Status</h2>
      <p className="text-sm text-gray-500 mb-3">Label each property to keep track of where things stand.</p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {properties.map((property) => (
          <div key={property.id} className="flex items-center justify-between border rounded-lg px-3 py-2">
            <span className="text-sm truncate">{property.address?.split(',')[0] ?? 'Property'}</span>
            <select
              className="text-sm border border-gray-300 rounded px-2 py-1"
              value={decisionStatusByPropertyId?.[property.id] ?? ''}
              disabled={busy === property.id}
              onChange={(e) => handleChange(property.id, e.target.value)}
            >
              <option value="" disabled>Set status</option>
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        ))}
      </div>
    </section>
  );
}
