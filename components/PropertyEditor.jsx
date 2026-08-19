'use client';

import { useState } from 'react';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import RLButton from '@/components/RLButton';
import { propertyLabel } from '@/lib/propertyLabel';

const UTILITY_KEYS = ['heat', 'hot_water', 'electricity', 'gas', 'water', 'internet'];
const MORE_DETAILS_FIELDS = [
  'sqft', 'property_type', 'pet_policy', 'parking_info',
  'deposit_amount', 'broker_fee', 'application_fee', 'lease_term_months',
  'required_fees_status', 'available_date',
];

function toFormState(property) {
  return {
    nickname: property.nickname ?? '',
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
    deposit_rule: property.deposit_rule ?? null,
    broker_fee: property.broker_fee ?? '',
    application_fee: property.application_fee ?? '',
    application_fee_basis: property.application_fee_basis ?? '',
    required_fees_status: property.required_fees_status ?? '',
    available_date: property.available_date ?? '',
    photo_reliability: property.photo_reliability ?? '',
    lease_term_months: property.lease_term_months ?? '',
    image_urls: (property.image_urls ?? []).join(', '),
    elevator: property.fact_states?.elevator?.status === 'confirmed_present'
      ? 'yes'
      : property.fact_states?.elevator?.status === 'confirmed_absent'
        ? 'no'
        : '',
    laundry: property.fact_states?.laundry?.value ?? '',
    commute_minutes: property.fact_states?.commute?.value ?? '',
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
  const [saveError, setSaveError] = useState('');
  // Confirmed properties collapse to a summary, matching the results
  // PropertyCard's own expand/collapse pattern — unconfirmed ones start open
  // since they still need review.
  const [expanded, setExpanded] = useState(!property.user_confirmed);
  const [showMore, setShowMore] = useState(
    () => property.source !== 'manual' && (property.missing_fields ?? []).some((f) => MORE_DETAILS_FIELDS.includes(f))
  );
  const [showFloorPlans, setShowFloorPlans] = useState(false);
  const color = PROPERTY_COLOR[index % PROPERTY_COLOR.length];
  const optionLetter = String.fromCharCode(65 + index);
  const isExpanded = !property.user_confirmed || expanded;

  const isMissing = (field) => property.missing_fields?.includes(field);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function setUtilityStatus(key, status) {
    setForm((f) => ({
      ...f,
      utilities_included: Object.fromEntries(Object.entries({
        ...f.utilities_included,
        ...(status === 'included' ? { [key]: true } : status === 'tenant_paid' ? { [key]: false } : {}),
      }).filter(([candidate]) => status !== 'unknown' || candidate !== key)),
    }));
  }

  function updateDepositAmount(value) {
    setForm((f) => ({ ...f, deposit_amount: value, deposit_rule: null }));
  }

  async function handleConfirm() {
    setSaving(true);
    setSaveError('');
    const payload = {
      nickname: form.nickname.trim() || null,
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
      image_urls: form.image_urls.split(',').map((s) => s.trim()).filter(Boolean),
      fact_states: {
        ...(property.fact_states ?? {}),
        elevator: form.elevator === 'yes'
          ? { status: 'confirmed_present', value: true, source: 'user' }
          : form.elevator === 'no'
            ? { status: 'confirmed_absent', value: false, source: 'user' }
            : { status: 'unknown', value: null, source: 'user' },
        laundry: form.laundry
          ? { status: 'confirmed_present', value: form.laundry, source: 'user' }
          : { status: 'unknown', value: null, source: 'user' },
        commute: form.commute_minutes !== ''
          ? { status: 'confirmed_present', value: toNumberOrNull(form.commute_minutes), source: 'user' }
          : { status: 'unknown', value: null, source: 'user' },
      },
    };

    // These fields are available after migration 0009. Omit them when an
    // older Rental Case row came from a schema that does not expose them yet.
    const optionalFields = {
      deposit_rule: form.deposit_rule,
      application_fee_basis: form.application_fee_basis || null,
      required_fees_status: form.required_fees_status || null,
      available_date: form.available_date || null,
      photo_reliability: form.photo_reliability || null,
      extraction_evidence: property.extraction_evidence ?? {},
    };
    for (const [field, value] of Object.entries(optionalFields)) {
      if (Object.prototype.hasOwnProperty.call(property, field)) payload[field] = value;
    }
    payload.missing_fields = Object.entries(payload)
      .filter(([k, v]) => ![
        'nickname', 'utilities_included', 'image_urls', 'deposit_rule',
        'application_fee_basis', 'photo_reliability', 'extraction_evidence',
      ].includes(k) && (v === null || v === ''))
      .map(([k]) => k);
    payload.user_confirmed = true;

    try {
      const savedProperty = await onSave(payload);
      if (!savedProperty?.user_confirmed) {
        throw new Error('The listing was not confirmed. Please try again.');
      }
      setExpanded(false);
    } catch (error) {
      setSaveError(error.message || 'Could not confirm this listing. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border-2 border-ink rounded-2xl bg-cream-raised overflow-hidden">
      <div
        className={`flex items-center justify-between gap-3 px-5 py-3 ${
          property.user_confirmed ? 'bg-moss/15' : 'border-b-2 border-ink'
        }`}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => property.user_confirmed && setExpanded((v) => !v)}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && property.user_confirmed) {
              e.preventDefault();
              setExpanded((v) => !v);
            }
          }}
          className={`flex items-center gap-2.5 min-w-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-signal rounded-lg ${property.user_confirmed ? 'cursor-pointer' : 'cursor-default'}`}
        >
          <span
            className="shrink-0 w-6 h-6 rounded-full text-white text-xs font-bold flex items-center justify-center border-2 border-ink"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          >
            {optionLetter}
          </span>
          <span className="min-w-0">
            <p className="font-bold text-sm truncate">
              {propertyLabel({ nickname: form.nickname, address: form.address }, `Listing ${optionLetter}`)}
            </p>
            <span className={`block text-xs truncate ${property.user_confirmed ? 'text-moss' : 'text-ink/60'}`}>
              {property.user_confirmed ? 'Confirmed correct' : 'Review and confirm the details below'}
              {form.rent ? ` · $${Number(form.rent).toLocaleString()}/mo` : ''}
            </span>
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {property.user_confirmed && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="text-xs font-semibold text-ink/60 hover:underline"
            >
              {isExpanded ? 'Hide details' : 'Edit details'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDelete(property.id)}
            className="text-xs font-semibold text-ink/60 hover:text-coral hover:underline"
          >
            Remove
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="p-5">
          {property.image_urls?.length > 0 ? (
            <div className="flex gap-2 overflow-x-auto mb-4 -mx-1 px-1">
              {property.image_urls.slice(0, 6).map((url, i) => (
                // eslint-disable-next-line @next/next/no-img-element -- arbitrary external listing photos, no fixed domain to allowlist
                <img
                  key={i}
                  src={url}
                  alt={`${propertyLabel({ nickname: form.nickname, address: form.address }, 'Property')} photo ${i + 1}`}
                  className="h-24 w-32 object-cover rounded-xl border-2 border-ink shrink-0 bg-cream"
                />
              ))}
            </div>
          ) : (
            <div className="mb-4 h-20 rounded-xl border-2 border-dashed border-ink/40 flex items-center justify-center text-xs text-ink/50">
              No photos yet
            </div>
          )}
          {form.photo_reliability === 'representative' && (
            <p className="-mt-2 mb-4 text-xs text-coral">
              These photos may show another unit with a similar layout, not this exact apartment.
            </p>
          )}

          <div className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
            <label className="col-span-2">
              <span className="block text-xs text-ink/60 mb-0.5">Nickname (optional)</span>
              <input className={inputClass(false)} value={form.nickname}
                onChange={(e) => update('nickname', e.target.value)}
                placeholder="Set nickname (optional)" />
            </label>

            <label className="col-span-2">
              <span className="flex items-center justify-between mb-0.5">
                <span className="text-xs text-ink/60">Address</span>
                {property.source_url && (
                  <a
                    href={property.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-signal hover:underline"
                  >
                    View original listing ↗
                  </a>
                )}
              </span>
              <input className={inputClass(isMissing('address'))} value={form.address}
                onChange={(e) => update('address', e.target.value)} />
            </label>

            <label>
              <span className="block text-xs text-ink/60 mb-0.5">Rent ($/mo)</span>
              <input className={inputClass(isMissing('rent'))} type="number" value={form.rent}
                onChange={(e) => update('rent', e.target.value)} />
            </label>
            <label className="flex items-end gap-1.5 pb-1.5 text-xs text-ink/70">
              <input type="checkbox" checked={form.rent_is_estimate}
                onChange={(e) => update('rent_is_estimate', e.target.checked)} />
              Rent is a &ldquo;starting at&rdquo; estimate
            </label>

            <label className="col-span-2">
              <span className="block text-xs text-ink/60 mb-0.5">Additional required fees</span>
              <select className={inputClass(isMissing('required_fees_status'))} value={form.required_fees_status}
                onChange={(e) => update('required_fees_status', e.target.value)}>
                <option value="">Not confirmed</option>
                <option value="unconfirmed">The listing says required fees may apply</option>
                <option value="none_confirmed">No additional required fees confirmed</option>
              </select>
              {form.required_fees_status === 'unconfirmed' && (
                <span className="block mt-1 text-xs text-coral">Base rent is listed, but the true monthly total still needs confirmation.</span>
              )}
            </label>

            {property.rent_min != null && property.rent_max != null && property.rent_min !== property.rent_max && (
              <div className="col-span-2 -mt-1.5">
                <p className="text-xs text-ink/60">
                  This building lists ${Number(property.rent_min).toLocaleString()}–${Number(property.rent_max).toLocaleString()}/mo
                  across floor plans — rent above is the cheapest one.{' '}
                  {Array.isArray(property.floor_plans) && property.floor_plans.length > 1 && (
                    <button type="button" onClick={() => setShowFloorPlans((v) => !v)}
                      className="font-semibold text-signal hover:underline">
                      {showFloorPlans ? 'Hide floor plans' : 'See floor plans'}
                    </button>
                  )}
                </p>
                {showFloorPlans && Array.isArray(property.floor_plans) && (
                  <ul className="mt-1.5 space-y-1">
                    {property.floor_plans.map((fp, i) => (
                      <li key={i} className="text-xs text-ink/70">
                        {fp.name ?? `${fp.beds ?? '?'} bed / ${fp.baths ?? '?'} bath`}
                        {fp.sqft ? ` · ${fp.sqft} sqft` : ''}
                        {' · '}
                        {fp.min_price != null
                          ? fp.min_price === fp.max_price
                            ? `$${Number(fp.min_price).toLocaleString()}/mo`
                            : `$${Number(fp.min_price).toLocaleString()}–$${Number(fp.max_price).toLocaleString()}/mo`
                          : 'Price not listed'}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <label>
              <span className="block text-xs text-ink/60 mb-0.5">Beds</span>
              <input className={inputClass(isMissing('beds'))} type="number" value={form.beds}
                onChange={(e) => update('beds', e.target.value)} />
            </label>
            <label>
              <span className="block text-xs text-ink/60 mb-0.5">Baths</span>
              <input className={inputClass(isMissing('baths'))} type="number" value={form.baths}
                onChange={(e) => update('baths', e.target.value)} />
            </label>
          </div>

          {!showMore && (
            <button
              type="button"
              onClick={() => setShowMore(true)}
              className="text-xs font-semibold text-signal hover:underline mt-4"
            >
              + Add more details (sqft, fees, utilities, policies)
            </button>
          )}

          {showMore && (
            <div className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm mt-3 pt-3 border-t-2 border-ink/15">
              <label className="col-span-2">
                <span className="block text-xs text-ink/60 mb-0.5">Photo URLs (comma separated)</span>
                <input className={inputClass(false)} value={form.image_urls}
                  onChange={(e) => update('image_urls', e.target.value)}
                  placeholder="https://example.com/photo1.jpg, https://example.com/photo2.jpg" />
              </label>

              <label className="col-span-2">
                <span className="block text-xs text-ink/60 mb-0.5">Photos show</span>
                <select className={inputClass(false)} value={form.photo_reliability}
                  onChange={(e) => update('photo_reliability', e.target.value)}>
                  <option value="">Not confirmed</option>
                  <option value="exact_unit">This exact unit</option>
                  <option value="representative">Another unit / representative layout</option>
                </select>
              </label>

              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Sq ft</span>
                <input className={inputClass(isMissing('sqft'))} type="number" value={form.sqft}
                  onChange={(e) => update('sqft', e.target.value)} />
              </label>
              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Property type</span>
                <input className={inputClass(isMissing('property_type'))} value={form.property_type}
                  onChange={(e) => update('property_type', e.target.value)} placeholder="e.g. studio, 1BR" />
              </label>

              <label className="col-span-2">
                <span className="block text-xs text-ink/60 mb-0.5">Pet policy</span>
                <input className={inputClass(isMissing('pet_policy'))} value={form.pet_policy}
                  onChange={(e) => update('pet_policy', e.target.value)} placeholder="Not specified" />
              </label>

              <label className="col-span-2">
                <span className="block text-xs text-ink/60 mb-0.5">Parking</span>
                <input className={inputClass(isMissing('parking_info'))} value={form.parking_info}
                  onChange={(e) => update('parking_info', e.target.value)} placeholder="Not specified" />
              </label>

              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Elevator</span>
                <select className={inputClass(false)} value={form.elevator}
                  onChange={(e) => update('elevator', e.target.value)}>
                  <option value="">Not confirmed</option>
                  <option value="yes">Confirmed</option>
                  <option value="no">Confirmed absent</option>
                </select>
              </label>

              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Laundry</span>
                <select className={inputClass(false)} value={form.laundry}
                  onChange={(e) => update('laundry', e.target.value)}>
                  <option value="">Not confirmed</option>
                  <option value="in_unit">In-unit</option>
                  <option value="shared">Shared</option>
                  <option value="none">None</option>
                </select>
              </label>

              <label className="col-span-2">
                <span className="block text-xs text-ink/60 mb-0.5">Known commute (minutes each way)</span>
                <input className={inputClass(false)} type="number" min="0" value={form.commute_minutes}
                  onChange={(e) => update('commute_minutes', e.target.value)} placeholder="Optional for this comparison" />
              </label>

              <div className="col-span-2">
                <p className="text-xs text-ink/60 mb-1.5">Utilities</p>
                <div className="grid grid-cols-2 gap-2">
                  {UTILITY_KEYS.map((key) => (
                    <label key={key} className="text-xs text-ink/70">
                      <span className="block capitalize mb-0.5">{key.replace('_', ' ')}</span>
                      <select
                        className={inputClass(false)}
                        value={form.utilities_included?.[key] === true
                          ? 'included'
                          : form.utilities_included?.[key] === false
                            ? 'tenant_paid'
                            : 'unknown'}
                        onChange={(event) => setUtilityStatus(key, event.target.value)}
                      >
                        <option value="unknown">Not confirmed</option>
                        <option value="included">Included</option>
                        <option value="tenant_paid">Tenant-paid</option>
                      </select>
                    </label>
                  ))}
                </div>
              </div>

              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Security deposit</span>
                <input className={inputClass(isMissing('deposit_amount'))} type="number" value={form.deposit_amount}
                  onChange={(e) => updateDepositAmount(e.target.value)} />
                {form.deposit_rule?.type === 'months_of_rent' && (
                  <span className="block mt-1 text-xs text-ink/55">
                    Calculated from {form.deposit_rule.multiplier} month{Number(form.deposit_rule.multiplier) === 1 ? '' : 's'} of rent.
                  </span>
                )}
              </label>
              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Broker fee</span>
                <input className={inputClass(isMissing('broker_fee'))} type="number" value={form.broker_fee}
                  onChange={(e) => update('broker_fee', e.target.value)} />
              </label>
              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Application fee</span>
                <input className={inputClass(isMissing('application_fee'))} type="number" value={form.application_fee}
                  onChange={(e) => update('application_fee', e.target.value)} />
              </label>
              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Application fee applies</span>
                <select className={inputClass(false)} value={form.application_fee_basis}
                  onChange={(e) => update('application_fee_basis', e.target.value)}>
                  <option value="">Not confirmed</option>
                  <option value="per_applicant">Per applicant</option>
                  <option value="per_household">Per household</option>
                </select>
              </label>
              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Available date</span>
                <input className={inputClass(isMissing('available_date'))} type="date" value={form.available_date}
                  onChange={(e) => update('available_date', e.target.value)} />
              </label>
              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Lease term (months)</span>
                <input className={inputClass(isMissing('lease_term_months'))} type="number" value={form.lease_term_months}
                  onChange={(e) => update('lease_term_months', e.target.value)} />
              </label>
              {property.listing_updated_at && (
                <p className="col-span-2 text-xs text-ink/55">
                  Listing source updated {new Date(property.listing_updated_at).toLocaleString()}.
                </p>
              )}
            </div>
          )}

          {!property.user_confirmed && (
            <div className="mt-4">
              {saveError && (
                <p role="alert" className="mb-3 text-sm text-coral font-semibold">
                  {saveError}
                </p>
              )}
              <RLButton onClick={handleConfirm} disabled={saving} size="md">
                {saving ? 'Saving...' : 'Confirm this is correct'}
              </RLButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function inputClass() {
  return 'w-full border-2 border-ink rounded-xl px-2.5 py-2 focus:outline-none focus:border-signal';
}
