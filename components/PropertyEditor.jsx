'use client';

import { useState } from 'react';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import RLButton from '@/components/RLButton';
import { propertyLabel } from '@/lib/propertyLabel';

const MORE_DETAILS_FIELDS = [
  'sqft', 'property_type', 'pet_policy', 'parking_info',
  'deposit_amount', 'lease_term_months',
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
    deposit_amount: property.deposit_amount ?? '',
    deposit_rule: property.deposit_rule ?? null,
    photo_reliability: property.photo_reliability ?? '',
    lease_term_months: property.lease_term_months ?? '',
    air_conditioning: property.fact_states?.air_conditioning?.status === 'confirmed_present'
      ? 'yes'
      : property.fact_states?.air_conditioning?.status === 'confirmed_absent'
        ? 'no'
        : '',
    laundry: property.fact_states?.laundry?.value ?? '',
    additional_info: property.additional_info ?? '',
  };
}

function toNumberOrNull(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

export default function PropertyEditor({ property, index = 0, onSave, onDelete }) {
  const [form, setForm] = useState(() => toFormState(property));
  // The form copies `property` once; if the listing is updated from outside
  // (a save round-trip, or any later re-scrape), re-sync to the new data.
  const [syncedVersion, setSyncedVersion] = useState(property.updated_at);
  if (property.updated_at !== syncedVersion) {
    setSyncedVersion(property.updated_at);
    setForm(toFormState(property));
  }
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  // Confirmed properties collapse to a summary, matching the results
  // PropertyCard's own expand/collapse pattern — unconfirmed ones start open
  // since they still need review.
  const [expanded, setExpanded] = useState(!property.user_confirmed);
  const [showMore, setShowMore] = useState(
    () => (property.source !== 'manual' && (property.missing_fields ?? []).some((f) => MORE_DETAILS_FIELDS.includes(f)))
      || !!property.additional_info?.trim()
  );
  const [showFloorPlans, setShowFloorPlans] = useState(false);
  const color = PROPERTY_COLOR[index % PROPERTY_COLOR.length];
  const optionLetter = String.fromCharCode(65 + index);
  const isExpanded = !property.user_confirmed || expanded;

  const isMissing = (field) => property.missing_fields?.includes(field);
  // Scraped/photo listings that came back without a value say so in the
  // empty box instead of looking like nobody checked. Manual entries keep
  // their normal placeholders since nothing was searched for.
  const placeholderFor = (field, fallback) =>
    property.source !== 'manual' && isMissing(field) ? 'Could not be found' : fallback;

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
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
      deposit_amount: toNumberOrNull(form.deposit_amount),
      lease_term_months: toNumberOrNull(form.lease_term_months),
      // broker_fee, application_fee, application_fee_basis,
      // utilities_included, image_urls, required_fees_status,
      // available_date, and photo_reliability no longer have an edit box
      // here — they're scraper/Claude-populated only now, so we
      // deliberately don't send them at all and let whatever the scraper
      // found stand.
      fact_states: {
        ...(property.fact_states ?? {}),
        air_conditioning: form.air_conditioning === 'yes'
          ? { status: 'confirmed_present', value: true, source: 'user' }
          : form.air_conditioning === 'no'
            ? { status: 'confirmed_absent', value: false, source: 'user' }
            : { status: 'unknown', value: null, source: 'user' },
        laundry: form.laundry
          ? { status: 'confirmed_present', value: form.laundry, source: 'user' }
          : { status: 'unknown', value: null, source: 'user' },
        // commute also lost its manual override box — the spread above
        // preserves whatever's already there (scraped or a prior manual
        // value) instead of touching it.
      },
      additional_info: form.additional_info.trim() || null,
    };

    // These fields are available after migration 0009+. Omit them when an
    // older Shortlist row came from a schema that does not expose them yet.
    const optionalFields = {
      deposit_rule: form.deposit_rule,
      extraction_evidence: property.extraction_evidence ?? {},
    };
    for (const [field, value] of Object.entries(optionalFields)) {
      if (Object.prototype.hasOwnProperty.call(property, field)) payload[field] = value;
    }
    // Fields no longer sent in this payload (broker_fee, application_fee,
    // utilities_included, application_fee_basis, commute) keep whatever
    // missing-status they already had, instead of the recompute below
    // silently treating "not in this payload" as "not missing".
    const untouchedMissingFields = (property.missing_fields ?? []).filter(
      (f) => !Object.prototype.hasOwnProperty.call(payload, f)
    );
    payload.missing_fields = [
      ...Object.entries(payload)
        .filter(([k, v]) => ![
          'nickname', 'deposit_rule', 'extraction_evidence', 'additional_info',
        ].includes(k) && (v === null || v === ''))
        .map(([k]) => k),
      ...untouchedMissingFields,
    ];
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
                placeholder={placeholderFor('address')}
                onChange={(e) => update('address', e.target.value)} />
            </label>

            <label>
              <span className="block text-xs text-ink/60 mb-0.5">Rent ($/mo)</span>
              <input className={inputClass(isMissing('rent'))} type="number" value={form.rent}
                placeholder={placeholderFor('rent')}
                onChange={(e) => update('rent', e.target.value)} />
            </label>
            <label className="flex items-end gap-1.5 pb-1.5 text-xs text-ink/70">
              <input type="checkbox" checked={form.rent_is_estimate}
                onChange={(e) => update('rent_is_estimate', e.target.checked)} />
              Rent is a &ldquo;starting at&rdquo; estimate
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
                placeholder={placeholderFor('beds')}
                onChange={(e) => update('beds', e.target.value)} />
            </label>
            <label>
              <span className="block text-xs text-ink/60 mb-0.5">Baths</span>
              <input className={inputClass(isMissing('baths'))} type="number" value={form.baths}
                placeholder={placeholderFor('baths')}
                onChange={(e) => update('baths', e.target.value)} />
            </label>
          </div>

          {!showMore && (
            <button
              type="button"
              onClick={() => setShowMore(true)}
              className="text-xs font-semibold text-signal hover:underline mt-4"
            >
              + More details (size, pet & parking rules, lease term)
            </button>
          )}

          {showMore && (
            <div className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm mt-3 pt-3 border-t-2 border-ink/15">
              <label className="col-span-2">
                <span className="block text-xs text-ink/60 mb-0.5">Anything else about this place?</span>
                <textarea
                  className={`${inputClass(false)} min-h-[72px] resize-y`}
                  value={form.additional_info}
                  onChange={(e) => update('additional_info', e.target.value)}
                  placeholder="Fees, quirks, move-in notes — anything that doesn't fit above. We'll also drop in details we spot from the listing that don't have their own box."
                />
                {form.additional_info?.includes('From the listing (auto-detected)') && (
                  <span className="block mt-1 text-xs text-ink/50">
                    The auto-detected lines below came from the listing — edit or delete anything that&apos;s wrong.
                  </span>
                )}
              </label>

              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Sq ft</span>
                <input className={inputClass(isMissing('sqft'))} type="number" value={form.sqft}
                  placeholder={placeholderFor('sqft')}
                  onChange={(e) => update('sqft', e.target.value)} />
              </label>
              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Property type</span>
                <input className={inputClass(isMissing('property_type'))} value={form.property_type}
                  onChange={(e) => update('property_type', e.target.value)} placeholder={placeholderFor('property_type', 'e.g. studio, 1BR')} />
              </label>

              <label className="col-span-2">
                <span className="block text-xs text-ink/60 mb-0.5">Pet policy</span>
                <input className={inputClass(isMissing('pet_policy'))} value={form.pet_policy}
                  onChange={(e) => update('pet_policy', e.target.value)} placeholder={placeholderFor('pet_policy', 'Not specified')} />
              </label>

              <label className="col-span-2">
                <span className="block text-xs text-ink/60 mb-0.5">Parking</span>
                <input className={inputClass(isMissing('parking_info'))} value={form.parking_info}
                  onChange={(e) => update('parking_info', e.target.value)} placeholder={placeholderFor('parking_info', 'Not specified')} />
              </label>

              <label>
                <span className="block text-xs text-ink/60 mb-0.5">AC</span>
                <select className={inputClass(false)} value={form.air_conditioning}
                  onChange={(e) => update('air_conditioning', e.target.value)}>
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

              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Security deposit</span>
                <input className={inputClass(isMissing('deposit_amount'))} type="number" value={form.deposit_amount}
                  placeholder={placeholderFor('deposit_amount')}
                  onChange={(e) => updateDepositAmount(e.target.value)} />
                {form.deposit_rule?.type === 'months_of_rent' && (
                  <span className="block mt-1 text-xs text-ink/55">
                    Calculated from {form.deposit_rule.multiplier} month{Number(form.deposit_rule.multiplier) === 1 ? '' : 's'} of rent.
                  </span>
                )}
              </label>
              <label>
                <span className="block text-xs text-ink/60 mb-0.5">Lease term (months)</span>
                <input className={inputClass(isMissing('lease_term_months'))} type="number" value={form.lease_term_months}
                  placeholder={placeholderFor('lease_term_months')}
                  onChange={(e) => update('lease_term_months', e.target.value)} />
              </label>
              {property.listing_updated_at && (
                <p className="col-span-2 text-xs text-ink/55">
                  Listing source updated {new Date(property.listing_updated_at).toLocaleString()}.
                </p>
              )}
            </div>
          )}

          <div className="mt-4">
            {saveError && (
              <p role="alert" className="mb-3 text-sm text-coral font-semibold">
                {saveError}
              </p>
            )}
            <RLButton onClick={handleConfirm} disabled={saving} size="md">
              {saving ? 'Saving...' : property.user_confirmed ? 'Save changes' : 'Confirm this is correct'}
            </RLButton>
          </div>
        </div>
      )}
    </div>
  );
}

function inputClass() {
  return 'w-full border-2 border-ink rounded-xl px-2.5 py-2 focus:outline-none focus:border-signal';
}
