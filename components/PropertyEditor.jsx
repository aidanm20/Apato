'use client';

import { useState } from 'react';

const UTILITY_KEYS = ['heat', 'hot_water', 'electricity', 'gas', 'water', 'internet'];

function toFormState(property) {
  return {
    address: property.address ?? '',
    rent: property.rent ?? '',
    rent_is_estimate: !!property.rent_is_estimate,
    sqft: property.sqft ?? '',
    beds: property.beds ?? '',
    baths: property.baths ?? '',
    property_type: property.property_type ?? '',
    pet_policy: property.pet_policy ?? '',
    parking_info: property.parking_info ?? '',
    utilities_included: property.utilities_included ?? {},
    deposit_amount: property.deposit_amount ?? '',
    broker_fee: property.broker_fee ?? '',
    application_fee: property.application_fee ?? '',
    lease_term_months: property.lease_term_months ?? '',
  };
}

function toNumberOrNull(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

export default function PropertyEditor({ property, onSave, onDelete }) {
  const [form, setForm] = useState(() => toFormState(property));
  const [saving, setSaving] = useState(false);

  const isMissing = (field) => property.missing_fields?.includes(field);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function toggleUtility(key) {
    setForm((f) => ({
      ...f,
      utilities_included: { ...f.utilities_included, [key]: !f.utilities_included?.[key] },
    }));
  }

  async function handleConfirm() {
    setSaving(true);
    const payload = {
      address: form.address || null,
      rent: toNumberOrNull(form.rent),
      rent_is_estimate: form.rent_is_estimate,
      sqft: toNumberOrNull(form.sqft),
      beds: toNumberOrNull(form.beds),
      baths: toNumberOrNull(form.baths),
      property_type: form.property_type || null,
      pet_policy: form.pet_policy || null,
      parking_info: form.parking_info || null,
      utilities_included: form.utilities_included,
      deposit_amount: toNumberOrNull(form.deposit_amount),
      broker_fee: toNumberOrNull(form.broker_fee),
      application_fee: toNumberOrNull(form.application_fee),
      lease_term_months: toNumberOrNull(form.lease_term_months),
    };
    payload.missing_fields = Object.entries(payload)
      .filter(([k, v]) => k !== 'utilities_included' && (v === null || v === ''))
      .map(([k]) => k);
    payload.user_confirmed = true;

    await onSave(payload);
    setSaving(false);
  }

  return (
    <div className="border rounded-xl p-4">
      <div className="flex items-center justify-between mb-2">
        <p className="font-medium">
          {property.user_confirmed ? 'Confirmed' : 'Is the information below correct?'}
        </p>
        <button onClick={() => onDelete(property.id)} className="text-xs text-red-600 hover:underline">
          Remove
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <label className="col-span-2">
          Address
          <input className={inputClass(isMissing('address'))} value={form.address}
            onChange={(e) => update('address', e.target.value)} />
        </label>

        <label>
          Rent ($/mo)
          <input className={inputClass(isMissing('rent'))} type="number" value={form.rent}
            onChange={(e) => update('rent', e.target.value)} />
        </label>
        <label className="flex items-end gap-2">
          <input type="checkbox" checked={form.rent_is_estimate}
            onChange={(e) => update('rent_is_estimate', e.target.checked)} />
          Rent is a "starting at" estimate
        </label>

        <label>
          Sq ft
          <input className={inputClass(isMissing('sqft'))} type="number" value={form.sqft}
            onChange={(e) => update('sqft', e.target.value)} />
        </label>
        <label>
          Property type
          <input className={inputClass(isMissing('property_type'))} value={form.property_type}
            onChange={(e) => update('property_type', e.target.value)} placeholder="e.g. studio, 1BR" />
        </label>

        <label>
          Beds
          <input className={inputClass(isMissing('beds'))} type="number" value={form.beds}
            onChange={(e) => update('beds', e.target.value)} />
        </label>
        <label>
          Baths
          <input className={inputClass(isMissing('baths'))} type="number" value={form.baths}
            onChange={(e) => update('baths', e.target.value)} />
        </label>

        <label className="col-span-2">
          Pet policy
          <input className={inputClass(isMissing('pet_policy'))} value={form.pet_policy}
            onChange={(e) => update('pet_policy', e.target.value)} placeholder="Not specified" />
        </label>

        <label className="col-span-2">
          Parking
          <input className={inputClass(isMissing('parking_info'))} value={form.parking_info}
            onChange={(e) => update('parking_info', e.target.value)} placeholder="Not specified" />
        </label>

        <div className="col-span-2">
          <p className="mb-1">Utilities included</p>
          <div className="flex flex-wrap gap-3">
            {UTILITY_KEYS.map((key) => (
              <label key={key} className="flex items-center gap-1 text-xs">
                <input type="checkbox" checked={!!form.utilities_included?.[key]}
                  onChange={() => toggleUtility(key)} />
                {key.replace('_', ' ')}
              </label>
            ))}
          </div>
        </div>

        <label>
          Security deposit
          <input className={inputClass(isMissing('deposit_amount'))} type="number" value={form.deposit_amount}
            onChange={(e) => update('deposit_amount', e.target.value)} />
        </label>
        <label>
          Broker fee
          <input className={inputClass(isMissing('broker_fee'))} type="number" value={form.broker_fee}
            onChange={(e) => update('broker_fee', e.target.value)} />
        </label>
        <label>
          Application fee
          <input className={inputClass(isMissing('application_fee'))} type="number" value={form.application_fee}
            onChange={(e) => update('application_fee', e.target.value)} />
        </label>
        <label>
          Lease term (months)
          <input className={inputClass(isMissing('lease_term_months'))} type="number" value={form.lease_term_months}
            onChange={(e) => update('lease_term_months', e.target.value)} />
        </label>
      </div>

      {property.missing_fields?.length > 0 && (
        <p className="text-xs text-amber-600 mt-2">
          Not found in the source: {property.missing_fields.join(', ')}. Fill in what you know, or leave blank —
          we'll flag it as unconfirmed later instead of guessing.
        </p>
      )}

      {!property.user_confirmed && (
        <button
          onClick={handleConfirm}
          disabled={saving}
          className="mt-3 bg-black text-white text-sm px-4 py-2 rounded-lg hover:bg-gray-800"
        >
          {saving ? 'Saving...' : 'Confirm this is correct'}
        </button>
      )}
    </div>
  );
}

function inputClass(missing) {
  return `w-full border rounded px-2 py-1 mt-0.5 ${missing ? 'border-amber-400 bg-amber-50 text-gray-900' : 'border-gray-300'}`;
}
