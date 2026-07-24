'use client';

import { useState } from 'react';

const COMMUTE_MODES = ['walk', 'bike', 'drive', 'transit'];
const DETAIL_LEVELS = ['quick', 'detailed'];

function toFormState(profile) {
  return {
    commute_destination_address: profile?.commute_destination_address ?? '',
    commute_mode: profile?.commute_mode ?? '',
    adults: profile?.household?.adults ?? '',
    kids: profile?.household?.kids ?? '',
    roommates: profile?.household?.roommates ?? '',
    has_pet: profile?.has_pet ?? false,
    pet_details: profile?.pet_details ?? '',
    needs_parking: profile?.needs_parking ?? false,
    monthly_budget: profile?.monthly_budget ?? '',
    movein_budget: profile?.movein_budget ?? '',
    must_haves: (profile?.must_haves ?? []).join(', '),
    avoid_conditions: (profile?.avoid_conditions ?? []).join(', '),
    priorities: (profile?.priorities ?? []).map((p) => `${p.dimension}: ${p.weight}`).join('\n'),
    detail_level: profile?.detail_level ?? 'quick',
    free_text_notes: profile?.free_text_notes ?? '',
  };
}

function parsePriorities(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [dimension, weight] = line.split(':').map((s) => s.trim());
      return { dimension, weight: Number(weight) || 3 };
    });
}

function toNumberOrNull(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

export default function ProfileEditor({ profile, onSave, onKeepTalking }) {
  const [form, setForm] = useState(() => toFormState(profile));
  const [saving, setSaving] = useState(false);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function buildPayload(confirmed) {
    return {
      commute_destination_address: form.commute_destination_address || null,
      commute_mode: form.commute_mode || null,
      household: {
        adults: toNumberOrNull(form.adults),
        kids: toNumberOrNull(form.kids),
        roommates: toNumberOrNull(form.roommates),
      },
      has_pet: form.has_pet,
      pet_details: form.pet_details || null,
      needs_parking: form.needs_parking,
      monthly_budget: toNumberOrNull(form.monthly_budget),
      movein_budget: toNumberOrNull(form.movein_budget),
      must_haves: form.must_haves.split(',').map((s) => s.trim()).filter(Boolean),
      avoid_conditions: form.avoid_conditions.split(',').map((s) => s.trim()).filter(Boolean),
      priorities: parsePriorities(form.priorities),
      detail_level: form.detail_level,
      free_text_notes: form.free_text_notes || null,
      confirmed,
    };
  }

  async function handleSave(confirmed) {
    setSaving(true);
    await onSave(buildPayload(confirmed));
    setSaving(false);
  }

  return (
    <div className="border border-gray-300 rounded-xl bg-white p-5 space-y-5">
      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500 font-medium mb-1.5">Commute</p>
        <input
          className={`${fieldClass()} mb-2`}
          placeholder="Main commute destination"
          value={form.commute_destination_address}
          onChange={(e) => update('commute_destination_address', e.target.value)}
        />
        <select
          className={fieldClass('w-auto')}
          value={form.commute_mode}
          onChange={(e) => update('commute_mode', e.target.value)}
        >
          <option value="">Travel mode not set</option>
          {COMMUTE_MODES.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </div>

      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500 font-medium mb-1.5">Household</p>
        <div className="flex gap-2">
          <input className={`${fieldClass()} w-1/3`} type="number"
            placeholder="Adults" value={form.adults} onChange={(e) => update('adults', e.target.value)} />
          <input className={`${fieldClass()} w-1/3`} type="number"
            placeholder="Kids" value={form.kids} onChange={(e) => update('kids', e.target.value)} />
          <input className={`${fieldClass()} w-1/3`} type="number"
            placeholder="Roommates" value={form.roommates} onChange={(e) => update('roommates', e.target.value)} />
        </div>
      </div>

      <div className="flex gap-6">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.has_pet} onChange={(e) => update('has_pet', e.target.checked)} />
          Has a pet
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.needs_parking} onChange={(e) => update('needs_parking', e.target.checked)} />
          Needs parking
        </label>
      </div>
      {form.has_pet && (
        <input
          className={fieldClass()}
          placeholder="Pet details"
          value={form.pet_details}
          onChange={(e) => update('pet_details', e.target.value)}
        />
      )}

      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500 font-medium mb-1.5">Budget</p>
        <div className="flex gap-2">
          <input className={`${fieldClass()} w-1/2`} type="number"
            placeholder="Monthly budget" value={form.monthly_budget} onChange={(e) => update('monthly_budget', e.target.value)} />
          <input className={`${fieldClass()} w-1/2`} type="number"
            placeholder="Move-in cash budget" value={form.movein_budget} onChange={(e) => update('movein_budget', e.target.value)} />
        </div>
      </div>

      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500 font-medium mb-1.5">Must-haves (comma separated)</p>
        <input className={fieldClass()}
          value={form.must_haves} onChange={(e) => update('must_haves', e.target.value)} />
      </div>

      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500 font-medium mb-1.5">Conditions to avoid (comma separated)</p>
        <input className={fieldClass()}
          value={form.avoid_conditions} onChange={(e) => update('avoid_conditions', e.target.value)} />
      </div>

      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500 font-medium mb-1.5">Priorities</p>
        <p className="text-xs text-gray-500 mb-1.5">One per line, &ldquo;dimension: weight 1&ndash;5&rdquo; — e.g. &ldquo;commute: 5&rdquo;</p>
        <textarea className={fieldClass()} rows={3}
          value={form.priorities} onChange={(e) => update('priorities', e.target.value)} />
      </div>

      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500 font-medium mb-1.5">Preferred detail level</p>
        <select className={fieldClass('w-auto')}
          value={form.detail_level} onChange={(e) => update('detail_level', e.target.value)}>
          {DETAIL_LEVELS.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>

      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500 font-medium mb-1.5">Anything else you told us</p>
        <textarea className={fieldClass()} rows={2}
          value={form.free_text_notes} onChange={(e) => update('free_text_notes', e.target.value)} />
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-gray-200">
        <button
          onClick={() => handleSave(true)}
          disabled={saving}
          className="mt-4 bg-green-700 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-green-800 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Confirm'}
        </button>
        <button
          onClick={() => handleSave(false)}
          disabled={saving}
          className="mt-4 border border-gray-300 text-sm px-4 py-2 rounded-lg hover:bg-gray-50 disabled:opacity-50"
        >
          Save Edits
        </button>
        <button
          onClick={onKeepTalking}
          className="mt-4 text-sm px-4 py-2 rounded-lg text-gray-600 hover:underline"
        >
          Keep Talking to AI
        </button>
      </div>
    </div>
  );
}

function fieldClass(extra = 'w-full') {
  return `${extra} border border-gray-300 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700/40 focus:border-green-700`;
}
