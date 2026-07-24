'use client';

import { useState } from 'react';
import { PROPERTY_COLOR } from '@/lib/chartColors';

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

export default function PropertyEditor({ property, index = 0, onSave, onDelete }) {
  const [form, setForm] = useState(() => toFormState(property));
  const [saving, setSaving] = useState(false);
  const color = PROPERTY_COLOR[index % PROPERTY_COLOR.length];
  const optionLetter = String.fromCharCode(65 + index);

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
    <div
      className={`border rounded-xl bg-white overflow-hidden ${
        property.user_confirmed ? 'border-green-700' : 'border-gray-300'
      }`}
    >
      <div
        className={`flex items-center justify-between gap-3 px-5 py-3 ${
          property.user_confirmed ? 'bg-green-50' : 'border-b border-gray-200'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="shrink-0 w-6 h-6 rounded-full text-white text-xs font-semibold flex items-center justify-center"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          >
            {optionLetter}
          </span>
          <p className="font-medium text-sm truncate">
            {property.user_confirmed ? (
              <span className="text-green-700">Confirmed correct</span>
            ) : (
              <span className="text-gray-900">Is the information below correct?</span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onDelete(property.id)}
          className="shrink-0 text-xs text-gray-500 hover:text-red-700 hover:underline"
        >
          Remove
        </button>
      </div>

      <div className="p-5">
        <div className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
          <label className="col-span-2">
            <span className="block text-xs text-gray-500 mb-0.5">Address</span>
            <input className={inputClass(isMissing('address'))} value={form.address}
              onChange={(e) => update('address', e.target.value)} />
          </label>

          <label>
            <span className="block text-xs text-gray-500 mb-0.5">Rent ($/mo)</span>
            <input className={inputClass(isMissing('rent'))} type="number" value={form.rent}
              onChange={(e) => update('rent', e.target.value)} />
          </label>
          <label className="flex items-end gap-1.5 pb-1.5 text-xs text-gray-600">
            <input type="checkbox" checked={form.rent_is_estimate}
              onChange={(e) => update('rent_is_estimate', e.target.checked)} />
            Rent is a &ldquo;starting at&rdquo; estimate
          </label>

          <label>
            <span className="block text-xs text-gray-500 mb-0.5">Sq ft</span>
            <input className={inputClass(isMissing('sqft'))} type="number" value={form.sqft}
              onChange={(e) => update('sqft', e.target.value)} />
          </label>
          <label>
            <span className="block text-xs text-gray-500 mb-0.5">Property type</span>
            <input className={inputClass(isMissing('property_type'))} value={form.property_type}
              onChange={(e) => update('property_type', e.target.value)} placeholder="e.g. studio, 1BR" />
          </label>

          <label>
            <span className="block text-xs text-gray-500 mb-0.5">Beds</span>
            <input className={inputClass(isMissing('beds'))} type="number" value={form.beds}
              onChange={(e) => update('beds', e.target.value)} />
          </label>
          <label>
            <span className="block text-xs text-gray-500 mb-0.5">Baths</span>
            <input className={inputClass(isMissing('baths'))} type="number" value={form.baths}
              onChange={(e) => update('baths', e.target.value)} />
          </label>

          <label className="col-span-2">
            <span className="block text-xs text-gray-500 mb-0.5">Pet policy</span>
            <input className={inputClass(isMissing('pet_policy'))} value={form.pet_policy}
              onChange={(e) => update('pet_policy', e.target.value)} placeholder="Not specified" />
          </label>

          <label className="col-span-2">
            <span className="block text-xs text-gray-500 mb-0.5">Parking</span>
            <input className={inputClass(isMissing('parking_info'))} value={form.parking_info}
              onChange={(e) => update('parking_info', e.target.value)} placeholder="Not specified" />
          </label>

          <div className="col-span-2">
            <p className="text-xs text-gray-500 mb-1.5">Utilities included</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {UTILITY_KEYS.map((key) => (
                <label key={key} className="flex items-center gap-1.5 text-xs text-gray-700">
                  <input type="checkbox" checked={!!form.utilities_included?.[key]}
                    onChange={() => toggleUtility(key)} />
                  {key.replace('_', ' ')}
                </label>
              ))}
            </div>
          </div>

          <label>
            <span className="block text-xs text-gray-500 mb-0.5">Security deposit</span>
            <input className={inputClass(isMissing('deposit_amount'))} type="number" value={form.deposit_amount}
              onChange={(e) => update('deposit_amount', e.target.value)} />
          </label>
          <label>
            <span className="block text-xs text-gray-500 mb-0.5">Broker fee</span>
            <input className={inputClass(isMissing('broker_fee'))} type="number" value={form.broker_fee}
              onChange={(e) => update('broker_fee', e.target.value)} />
          </label>
          <label>
            <span className="block text-xs text-gray-500 mb-0.5">Application fee</span>
            <input className={inputClass(isMissing('application_fee'))} type="number" value={form.application_fee}
              onChange={(e) => update('application_fee', e.target.value)} />
          </label>
          <label>
            <span className="block text-xs text-gray-500 mb-0.5">Lease term (months)</span>
            <input className={inputClass(isMissing('lease_term_months'))} type="number" value={form.lease_term_months}
              onChange={(e) => update('lease_term_months', e.target.value)} />
          </label>
        </div>

        {property.source !== 'manual' && property.missing_fields?.length > 0 && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-4">
            Not found in the source: {property.missing_fields.join(', ')}. Fill in what you know, or leave blank —
            we&rsquo;ll flag it as unconfirmed later instead of guessing.
          </p>
        )}

        {!property.user_confirmed && (
          <button
            onClick={handleConfirm}
            disabled={saving}
            className="mt-4 bg-green-700 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-green-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Confirm this is correct'}
          </button>
        )}
      </div>
    </div>
  );
}

function inputClass(missing) {
  return `w-full border rounded px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-green-700/40 focus:border-green-700 ${
    missing ? 'border-amber-400 bg-amber-50 text-amber-900' : 'border-gray-300'
  }`;
}
