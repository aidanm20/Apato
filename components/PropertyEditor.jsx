'use client';

import { useRef, useState } from 'react';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import RLButton from '@/components/RLButton';
import { safeHttpUrl } from '@/lib/safeUrl';
import { propertyLabel } from '@/lib/propertyLabel';

// Every fact the user can confirm. `type` drives the inline editor; rows with a
// value render in the summary, rows without one go in "Not found in the listing".
const FIELDS = [
  { key: 'address', label: 'Address', type: 'text', placeholder: 'Street address' },
  { key: 'rent', label: 'Rent', type: 'number', placeholder: '$ per month' },
  { key: 'beds', label: 'Beds', type: 'number', placeholder: 'e.g. 1' },
  { key: 'baths', label: 'Baths', type: 'number', placeholder: 'e.g. 1' },
  { key: 'sqft', label: 'Size', type: 'number', placeholder: 'Square feet' },
  { key: 'property_type', label: 'Property type', type: 'text', placeholder: 'e.g. studio, 1BR' },
  { key: 'pet_policy', label: 'Pets', type: 'text', placeholder: 'e.g. cats allowed, no dogs' },
  { key: 'parking_info', label: 'Parking', type: 'text', placeholder: 'e.g. street only' },
  {
    key: 'air_conditioning', label: 'AC', type: 'select',
    options: [['yes', 'Has AC'], ['no', 'No AC']],
  },
  {
    key: 'laundry', label: 'Laundry', type: 'select',
    options: [['in_unit', 'In-unit'], ['shared', 'Shared'], ['none', 'No laundry']],
  },
  { key: 'deposit_amount', label: 'Security deposit', type: 'number', placeholder: '$' },
  { key: 'lease_term_months', label: 'Lease term', type: 'number', placeholder: 'Months' },
];

// Fields a comparison can't work without — their "not found" row is shown
// open instead of tucked behind the collapsed section.
const ESSENTIAL_FIELDS = ['address', 'rent'];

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

const money = (v) => `$${Number(v).toLocaleString()}`;

// Display order and names for the open-ended extras the model finds.
const DETAIL_CATEGORIES = [
  ['utilities', 'Utilities'],
  ['unit_features', 'Unit features'],
  ['building', 'Building'],
  ['policies', 'Policies'],
  ['fees', 'Fees'],
  ['location', 'Location & transit'],
  ['other', 'Other'],
];

const MAX_PHOTOS = 6;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

// Shrinks an uploaded photo to a JPEG data URL (max 1280px on the long side)
// so a phone photo doesn't put several MB into the listing row.
function fileToResizedDataUrl(file, maxSide = 1280) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not read ${file.name}.`));
    };
    img.src = url;
  });
}

function displayValue(key, form) {
  const v = form[key];
  switch (key) {
    case 'rent': return `${money(v)}/mo`;
    case 'sqft': return `${Number(v).toLocaleString()} sqft`;
    case 'deposit_amount': return money(v);
    case 'lease_term_months': return `${v} month${Number(v) === 1 ? '' : 's'}`;
    case 'air_conditioning': return v === 'yes' ? 'Has AC' : 'No AC';
    case 'laundry': return { in_unit: 'In-unit', shared: 'Shared', none: 'No laundry' }[v] ?? String(v);
    default: return String(v);
  }
}

export default function PropertyEditor({ property, index = 0, onSave, onDelete }) {
  const [form, setForm] = useState(() => toFormState(property));
  const [photos, setPhotos] = useState(() => property.image_urls ?? []);
  const [photosChanged, setPhotosChanged] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const photoInputRef = useRef(null);
  // Open-ended extras (dishwasher, doorman, who pays heat...) live in fact_states.
  const [otherDetails, setOtherDetails] = useState(() => property.fact_states?.other_details ?? []);
  const [showOtherDetails, setShowOtherDetails] = useState(false);
  // The form copies `property` once; if the listing is updated from outside
  // (a save round-trip, or any later re-scrape), re-sync to the new data.
  const [syncedVersion, setSyncedVersion] = useState(property.updated_at);
  if (property.updated_at !== syncedVersion) {
    setSyncedVersion(property.updated_at);
    setForm(toFormState(property));
    setPhotos(property.image_urls ?? []);
    setPhotosChanged(false);
    setOtherDetails(property.fact_states?.other_details ?? []);
  }
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  // Confirmed properties collapse to a summary, matching the results
  // PropertyCard's own expand/collapse pattern — unconfirmed ones start open
  // since they still need review.
  const [expanded, setExpanded] = useState(!property.user_confirmed);
  // Which row is being edited inline ('nickname' / 'additional_info' count too).
  const [editing, setEditing] = useState(null);
  const [showMissing, setShowMissing] = useState(false);
  const [showFloorPlans, setShowFloorPlans] = useState(false);
  const color = PROPERTY_COLOR[index % PROPERTY_COLOR.length];
  const optionLetter = String.fromCharCode(65 + index);
  const isExpanded = !property.user_confirmed || expanded;

  // Utilities have no edit box (they come straight from the listing), so show
  // them as a read-only row instead of repeating them in Notes.
  const utilitySummary = (() => {
    const map = property.utilities_included;
    if (!map || typeof map !== 'object') return null;
    const label = (key) => key.replace(/_/g, ' ');
    const included = Object.entries(map).filter(([, v]) => v === true).map(([k]) => label(k));
    const tenantPaid = Object.entries(map).filter(([, v]) => v === false).map(([k]) => label(k));
    return included.length || tenantPaid.length ? { included, tenantPaid } : null;
  })();

  const isEmpty = (key, source = form) => source[key] === '' || source[key] === null || source[key] === undefined;
  // Rows are placed by what was saved, not by what's typed right now, so a row
  // doesn't hop between lists (and lose focus) while the user edits it.
  const saved = toFormState(property);
  const foundFields = FIELDS.filter((f) => !isEmpty(f.key, saved));
  const missingFields = FIELDS.filter((f) => isEmpty(f.key, saved));
  const essentialMissing = missingFields.filter((f) => ESSENTIAL_FIELDS.includes(f.key));
  const otherMissing = missingFields.filter((f) => !ESSENTIAL_FIELDS.includes(f.key));
  // A row stays where it was while it's being edited, so typing in a
  // "not found" field doesn't make it jump into the summary mid-keystroke.
  const missingOpen = showMissing || (editing !== null && otherMissing.some((f) => f.key === editing));

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function updateDepositAmount(value) {
    setForm((f) => ({ ...f, deposit_amount: value, deposit_rule: null }));
  }

  async function handleAddPhotos(fileList) {
    setPhotoError('');
    const room = MAX_PHOTOS - photos.length;
    const files = Array.from(fileList).filter((f) => PHOTO_TYPES.includes(f.type));
    if (files.length === 0) {
      setPhotoError('Choose JPG, PNG, WebP, or GIF images.');
      return;
    }
    if (room <= 0) {
      setPhotoError(`You can add up to ${MAX_PHOTOS} photos.`);
      return;
    }
    try {
      const added = await Promise.all(files.slice(0, room).map((f) => fileToResizedDataUrl(f)));
      setPhotos((prev) => [...prev, ...added]);
      setPhotosChanged(true);
      if (files.length > room) setPhotoError(`Only the first ${MAX_PHOTOS} photos were kept.`);
    } catch (err) {
      setPhotoError(err.message);
    }
  }

  function removePhoto(index) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
    setPhotosChanged(true);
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
        // Extras the user hasn't removed. Always written back so removing the
        // last one actually clears it.
        ...(otherDetails.length > 0 || property.fact_states?.other_details
          ? { other_details: otherDetails }
          : {}),
        // commute also lost its manual override box — the spread above
        // preserves whatever's already there (scraped or a prior manual
        // value) instead of touching it.
      },
      additional_info: form.additional_info.trim() || null,
    };

    // These fields are available after migration 0009+. Omit them when an
    // older Comparison row came from a schema that does not expose them yet.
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
    // Only send photos when the user changed them, so an untouched listing
    // doesn't re-upload its (possibly large) existing images.
    if (photosChanged) payload.image_urls = photos;
    payload.user_confirmed = true;

    try {
      const savedProperty = await onSave(payload);
      if (!savedProperty?.user_confirmed) {
        throw new Error('The listing was not confirmed. Please try again.');
      }
      setExpanded(false);
      setEditing(null);
    } catch (error) {
      setSaveError(error.message || 'Could not confirm this listing. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  // The input for one row while it's being edited.
  function renderEditor(field) {
    const done = () => setEditing(null);
    const onKeyDown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); done(); }
    };
    const onChange = field.key === 'deposit_amount'
      ? (e) => updateDepositAmount(e.target.value)
      : (e) => update(field.key, e.target.value);

    return (
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          {field.type === 'select' ? (
            <select autoFocus className={inputClass()} value={form[field.key]} onChange={onChange}>
              <option value="">Not confirmed</option>
              {field.options.map(([value, text]) => (
                <option key={value} value={value}>{text}</option>
              ))}
            </select>
          ) : (
            <input
              autoFocus
              className={inputClass()}
              type={field.type}
              value={form[field.key]}
              placeholder={field.placeholder}
              onChange={onChange}
              onKeyDown={onKeyDown}
            />
          )}
          <button type="button" onClick={done} className="shrink-0 text-xs font-bold text-signal hover:underline">
            Done
          </button>
        </div>
        {field.key === 'rent' && (
          <label className="mt-1.5 flex items-center gap-1.5 text-xs text-ink/70">
            <input type="checkbox" checked={form.rent_is_estimate}
              onChange={(e) => update('rent_is_estimate', e.target.checked)} />
            Rent is a &ldquo;starting at&rdquo; estimate
          </label>
        )}
      </div>
    );
  }

  // Small notes shown under a value, e.g. where a number came from.
  function renderRowNote(field) {
    if (field.key === 'deposit_amount' && form.deposit_rule?.type === 'months_of_rent') {
      const m = Number(form.deposit_rule.multiplier);
      return <span className="block text-xs text-ink/55">Calculated from {m} month{m === 1 ? '' : 's'} of rent</span>;
    }
    if (field.key === 'rent' && property.rent_min != null && property.rent_max != null && property.rent_min !== property.rent_max) {
      return (
        <span className="block text-xs text-ink/60">
          This building lists {money(property.rent_min)}&ndash;{money(property.rent_max)}/mo across floor plans; this is the cheapest.{' '}
          {Array.isArray(property.floor_plans) && property.floor_plans.length > 1 && (
            <button type="button" onClick={() => setShowFloorPlans((v) => !v)}
              className="font-semibold text-signal hover:underline">
              {showFloorPlans ? 'Hide floor plans' : 'See floor plans'}
            </button>
          )}
        </span>
      );
    }
    return null;
  }

  function renderFoundRow(field) {
    return (
      <li key={field.key} className="flex items-start gap-3 py-2.5">
        <span className="w-28 shrink-0 text-xs font-bold uppercase tracking-wide text-ink/55 pt-0.5">
          {field.label}
        </span>
        {editing === field.key ? renderEditor(field) : (
          <>
            <span className={`flex-1 min-w-0 text-sm break-words ${isEmpty(field.key) ? 'text-ink/50' : 'font-semibold'}`}>
              {isEmpty(field.key) ? 'Not found' : displayValue(field.key, form)}
              {field.key === 'rent' && !isEmpty('rent') && form.rent_is_estimate && (
                <span className="ml-2 align-middle rounded-full border border-coral bg-coral/15 px-2 py-0.5 text-[11px] font-bold text-ink">
                  Starting at
                </span>
              )}
              {renderRowNote(field)}
              {field.key === 'rent' && showFloorPlans && Array.isArray(property.floor_plans) && (
                <ul className="mt-1.5 space-y-1 font-normal">
                  {property.floor_plans.map((fp, i) => (
                    <li key={i} className="text-xs text-ink/70">
                      {fp.name ?? `${fp.beds ?? '?'} bed / ${fp.baths ?? '?'} bath`}
                      {fp.sqft ? ` · ${fp.sqft} sqft` : ''}
                      {' · '}
                      {fp.min_price != null
                        ? fp.min_price === fp.max_price
                          ? `${money(fp.min_price)}/mo`
                          : `${money(fp.min_price)}–${money(fp.max_price)}/mo`
                        : 'Price not listed'}
                    </li>
                  ))}
                </ul>
              )}
            </span>
            <button type="button" onClick={() => setEditing(field.key)}
              className="shrink-0 text-xs font-semibold text-ink/55 hover:text-ink hover:underline">
              Edit
            </button>
          </>
        )}
      </li>
    );
  }

  function renderMissingRow(field) {
    return (
      <li key={field.key} className="flex items-start gap-3 py-2">
        <span className="w-28 shrink-0 text-xs font-bold uppercase tracking-wide text-ink/55 pt-0.5">
          {field.label}
        </span>
        {editing === field.key ? renderEditor(field) : (
          <>
            <span className={`flex-1 min-w-0 text-sm break-words ${isEmpty(field.key) ? 'text-ink/50' : 'font-semibold'}`}>
              {isEmpty(field.key) ? 'Not found' : displayValue(field.key, form)}
            </span>
            <button type="button" onClick={() => setEditing(field.key)}
              className="shrink-0 text-xs font-semibold text-signal hover:underline">
              {isEmpty(field.key) ? 'Add' : 'Edit'}
            </button>
          </>
        )}
      </li>
    );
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
              {property.user_confirmed ? 'Confirmed correct' : 'Check what we found, then confirm'}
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
          <p className="text-xs uppercase tracking-wide text-ink/60 font-bold">Photos of the apartment</p>
          <p className="mb-2 text-xs text-ink/55">Shown on your comparison. We don&rsquo;t read these for details.</p>
          <div className="flex gap-2 overflow-x-auto mb-2 -mx-1 px-1 pt-1">
            {photos.slice(0, MAX_PHOTOS).map((url, i) => (
              <div key={`${i}-${url.slice(-24)}`} className="relative shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary external listing photos, no fixed domain to allowlist */}
                <img
                  src={url}
                  alt={`${propertyLabel({ nickname: form.nickname, address: form.address }, 'Property')} photo ${i + 1}`}
                  className="h-24 w-32 object-cover rounded-xl border-2 border-ink bg-cream"
                />
                <button
                  type="button"
                  onClick={() => removePhoto(i)}
                  aria-label={`Remove photo ${i + 1}`}
                  className="absolute -top-1 -right-1 w-5 h-5 flex items-center justify-center rounded-full bg-ink text-cream text-xs leading-none"
                >
                  ×
                </button>
              </div>
            ))}
            {photos.length < MAX_PHOTOS && (
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="h-24 w-32 shrink-0 rounded-xl border-2 border-dashed border-ink/40 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold text-ink/60 hover:border-ink hover:bg-cream"
              >
                <span className="text-xl leading-none" aria-hidden="true">+</span>
                {photos.length === 0 ? 'Add photos' : 'Add more'}
              </button>
            )}
            <input
              ref={photoInputRef}
              className="hidden"
              type="file"
              accept={PHOTO_TYPES.join(',')}
              multiple
              onChange={(e) => {
                if (e.target.files?.length) handleAddPhotos(e.target.files);
                e.target.value = ''; // allow re-selecting the same file later
              }}
            />
          </div>
          {photoError && <p role="alert" className="mb-2 text-xs text-coral font-semibold">{photoError}</p>}
          {photos.length === 0 && !photoError && (
            <p className="mb-3 text-xs text-ink/55">Copied listing text doesn&rsquo;t include photos. Save a few from the listing and add them here.</p>
          )}
          {form.photo_reliability === 'representative' && (
            <p className="mb-3 text-xs text-coral">
              These photos may show another unit with a similar layout, not this exact apartment.
            </p>
          )}
          <div className="mb-2" />


          {safeHttpUrl(property.source_url) && (
            <a
              href={safeHttpUrl(property.source_url)}
              target="_blank"
              rel="noopener noreferrer"
              className="mb-2 inline-block text-xs font-semibold text-signal hover:underline"
            >
              View original listing ↗
            </a>
          )}

          {/* What we found */}
          <p className="text-xs uppercase tracking-wide text-ink/60 font-bold">What we found</p>
          <ul className="divide-y divide-ink/10">
            {foundFields.map(renderFoundRow)}
            {utilitySummary && (
              <li className="flex items-start gap-3 py-2.5">
                <span className="w-28 shrink-0 text-xs font-bold uppercase tracking-wide text-ink/55 pt-0.5">Utilities</span>
                <span className="flex-1 min-w-0 text-sm font-semibold break-words">
                  {utilitySummary.included.length > 0 && <span className="block">Included: {utilitySummary.included.join(', ')}</span>}
                  {utilitySummary.tenantPaid.length > 0 && <span className="block">You pay: {utilitySummary.tenantPaid.join(', ')}</span>}
                </span>
              </li>
            )}
            {foundFields.length === 0 && !utilitySummary && (
              <li className="py-3 text-sm text-ink/60">
                We couldn&rsquo;t read any details from that. Add them below.
              </li>
            )}
          </ul>

          {/* Missing essentials stay in view: a comparison needs them */}
          {essentialMissing.length > 0 && (
            <ul className="mt-1 rounded-xl border-2 border-coral bg-coral/10 px-3 divide-y divide-ink/10">
              {essentialMissing.map(renderMissingRow)}
            </ul>
          )}

          {/* Everything else we didn't find, collapsed to a single line */}
          {otherMissing.length > 0 && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowMissing((v) => !v)}
                aria-expanded={missingOpen}
                className="w-full flex items-center justify-between gap-3 rounded-xl border-2 border-ink/25 px-3 py-2 text-left hover:bg-cream"
              >
                <span className="text-sm">
                  <span className="font-bold">{otherMissing.length} detail{otherMissing.length === 1 ? '' : 's'} not found</span>
                  <span className="text-ink/60"> &middot; add them now or ask the landlord later</span>
                </span>
                <span className="text-xs font-semibold text-ink/55">{missingOpen ? 'Hide' : 'Show'}</span>
              </button>
              {missingOpen && (
                <ul className="mt-1 px-3 divide-y divide-ink/10">
                  {otherMissing.map(renderMissingRow)}
                </ul>
              )}
            </div>
          )}

          {/* Everything else the listing says, grouped by category */}
          {otherDetails.length > 0 && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowOtherDetails((v) => !v)}
                aria-expanded={showOtherDetails}
                className="w-full flex items-center justify-between gap-3 rounded-xl border-2 border-ink/25 px-3 py-2 text-left hover:bg-cream"
              >
                <span className="text-sm">
                  <span className="font-bold">{otherDetails.length} more detail{otherDetails.length === 1 ? '' : 's'} we found</span>
                  <span className="text-ink/60"> &middot; amenities, building, policies</span>
                </span>
                <span className="text-xs font-semibold text-ink/55">{showOtherDetails ? 'Hide' : 'Show'}</span>
              </button>
              {showOtherDetails && (
                <div className="mt-2 space-y-3 px-1">
                  {DETAIL_CATEGORIES.map(([category, title]) => {
                    const items = otherDetails
                      .map((item, i) => ({ item, i }))
                      .filter(({ item }) => (item.category ?? 'other') === category);
                    if (items.length === 0) return null;
                    return (
                      <div key={category}>
                        <p className="text-xs uppercase tracking-wide text-ink/60 font-bold">{title}</p>
                        <ul className="divide-y divide-ink/10">
                          {items.map(({ item, i }) => (
                            <li key={`${i}-${item.label}`} className="flex items-start gap-3 py-1.5 text-sm">
                              <span className="flex-1 min-w-0 break-words">
                                <span className="font-semibold">{item.label}</span>
                                <span className="text-ink/70">: {item.value}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setOtherDetails((prev) => prev.filter((_, idx) => idx !== i))}
                                aria-label={`Remove ${item.label}`}
                                className="shrink-0 text-xs font-semibold text-ink/45 hover:text-coral hover:underline"
                              >
                                Remove
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                  <p className="text-xs text-ink/55">Wrong or not useful? Remove it. Anything we missed can go in Notes below.</p>
                </div>
              )}
            </div>
          )}

          {/* Free-form extras */}
          <div className="mt-4 pt-3 border-t-2 border-ink/15 space-y-3 text-sm">
            <div className="flex items-start gap-3">
              <span className="w-28 shrink-0 text-xs font-bold uppercase tracking-wide text-ink/55 pt-0.5">Nickname</span>
              {editing === 'nickname' ? (
                <div className="flex-1 flex items-center gap-2">
                  <input
                    autoFocus
                    className={inputClass()}
                    value={form.nickname}
                    placeholder="Set nickname (optional)"
                    onChange={(e) => update('nickname', e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setEditing(null); } }}
                  />
                  <button type="button" onClick={() => setEditing(null)} className="shrink-0 text-xs font-bold text-signal hover:underline">Done</button>
                </div>
              ) : (
                <>
                  <span className={`flex-1 min-w-0 break-words ${form.nickname ? 'font-semibold' : 'text-ink/50'}`}>
                    {form.nickname || 'None'}
                  </span>
                  <button type="button" onClick={() => setEditing('nickname')}
                    className="shrink-0 text-xs font-semibold text-signal hover:underline">
                    {form.nickname ? 'Edit' : 'Add'}
                  </button>
                </>
              )}
            </div>

            <div className="flex items-start gap-3">
              <span className="w-28 shrink-0 text-xs font-bold uppercase tracking-wide text-ink/55 pt-0.5">Notes</span>
              {editing === 'additional_info' ? (
                <div className="flex-1 min-w-0">
                  <textarea
                    autoFocus
                    className={`${inputClass()} min-h-[96px] resize-y`}
                    value={form.additional_info}
                    onChange={(e) => update('additional_info', e.target.value)}
                    placeholder="Fees, quirks, move-in notes — anything that doesn't fit above."
                  />
                  {form.additional_info?.includes('From the listing (auto-detected)') && (
                    <span className="block mt-1 text-xs text-ink/50">
                      The auto-detected lines came from the listing — edit or delete anything that&apos;s wrong.
                    </span>
                  )}
                  <button type="button" onClick={() => setEditing(null)} className="mt-1 text-xs font-bold text-signal hover:underline">Done</button>
                </div>
              ) : (
                <>
                  <span className={`flex-1 min-w-0 whitespace-pre-wrap break-words ${form.additional_info ? '' : 'text-ink/50'}`}>
                    {form.additional_info || 'None'}
                  </span>
                  <button type="button" onClick={() => setEditing('additional_info')}
                    className="shrink-0 text-xs font-semibold text-signal hover:underline">
                    {form.additional_info ? 'Edit' : 'Add'}
                  </button>
                </>
              )}
            </div>

            {property.listing_updated_at && (
              <p className="text-xs text-ink/55">
                Listing source updated {new Date(property.listing_updated_at).toLocaleString()}.
              </p>
            )}
          </div>

          <div className="mt-4">
            {saveError && (
              <p role="alert" className="mb-3 text-sm text-coral font-semibold">
                {saveError}
              </p>
            )}
            <RLButton onClick={handleConfirm} disabled={saving} size="md">
              {saving ? 'Saving...' : property.user_confirmed ? 'Save changes' : 'Looks right'}
            </RLButton>
          </div>
        </div>
      )}
    </div>
  );
}

function inputClass() {
  return 'w-full border-2 border-ink rounded-xl px-2.5 py-2 text-sm focus:outline-none focus:border-signal';
}
