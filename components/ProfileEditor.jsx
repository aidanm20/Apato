'use client';

import { useState } from 'react';
import { COMMUTE_MODES } from '@/lib/commuteModes';
import { lifestyleSummaryItems } from '@/lib/lifestyleProfile';
import IconBadge from '@/components/IconBadge';
import RLButton from '@/components/RLButton';

const DETAIL_LEVELS = ['quick', 'detailed'];

// The dimensions the scoring engine's keyword matcher (lib/priorityFit.js)
// recognizes by default. Sending the dimension key itself as `dimension` text
// satisfies its keyword match (e.g. "movein_affordability" contains "movein").
const PRIORITY_DIMENSIONS = [
  { key: 'monthly_affordability', label: 'Monthly cost', icon: 'dollar', color: 'zest' },
  { key: 'commute', label: 'Commute', icon: 'transit', color: 'signal' },
  { key: 'space', label: 'Space', icon: 'home', color: 'iris' },
  { key: 'day_to_day', label: 'Vibe', icon: 'heart', color: 'coral' },
];
const MANAGED_PRIORITY_KEYS = new Set([...PRIORITY_DIMENSIONS.map((dimension) => dimension.key), 'movein_affordability']);

function weightsFromPriorities(priorities) {
  const byDimension = Object.fromEntries((priorities ?? []).map((p) => [p.dimension, p.weight]));
  return Object.fromEntries(PRIORITY_DIMENSIONS.map((d) => {
    const value = Number(byDimension[d.key] ?? 3);
    return [d.key, Number.isFinite(value) ? Math.max(1, Math.min(5, value)) : 3];
  }));
}

function toFormState(profile) {
  const petDetails = profile?.pet_details && typeof profile.pet_details === 'object'
    ? profile.pet_details
    : {};
  return {
    commute_destination_address: profile?.commute_destination_address ?? '',
    commute_mode: profile?.commute_mode ?? '',
    adults: profile?.household?.adults ?? '',
    kids: profile?.household?.kids ?? '',
    roommates: profile?.household?.roommates ?? '',
    has_pet: profile?.has_pet ?? false,
    pet_type: petDetails.type ?? (profile?.has_pet ? 'other' : ''),
    pet_details: petDetails.notes ?? (typeof profile?.pet_details === 'string' ? profile.pet_details : ''),
    needs_parking: profile?.needs_parking ?? false,
    monthly_budget: profile?.monthly_budget ?? '',
    movein_budget: profile?.movein_budget ?? '',
    must_haves: (profile?.must_haves ?? []).join(', '),
    avoid_conditions: (profile?.avoid_conditions ?? []).join(', '),
    priorityWeights: weightsFromPriorities(profile?.priorities),
    // Priorities the AI conversation captured outside the four core dimensions
    // (e.g. pet_fit, parking_fit) — preserved as-is, not editable in this form.
    otherPriorities: (profile?.priorities ?? []).filter(
      (p) => !MANAGED_PRIORITY_KEYS.has(p.dimension)
    ),
    detail_level: profile?.detail_level ?? 'quick',
    free_text_notes: profile?.free_text_notes ?? '',
  };
}

function toNumberOrNull(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

function hasSecondaryData(profile) {
  return !!(
    profile?.household?.adults ||
    profile?.household?.kids ||
    profile?.household?.roommates ||
    profile?.has_pet ||
    profile?.needs_parking ||
    profile?.avoid_conditions?.length ||
    profile?.free_text_notes ||
    (profile?.detail_level && profile.detail_level !== 'quick')
  );
}

export default function ProfileEditor({ profile, onSave, onKeepTalking, embedded = false }) {
  const [form, setForm] = useState(() => toFormState(profile));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  // Household/avoid-conditions/detail-level/notes are secondary to the
  // decision-driving cards (budget, commute, must-haves, priorities) — keep
  // them collapsed by default so the review screen isn't 8 equal-weight
  // cards at once, unless there's already answered data worth showing.
  const [showMore, setShowMore] = useState(() => hasSecondaryData(profile));
  const lifestyle = lifestyleSummaryItems(profile);
  const lifestyleLabels = [
    ...lifestyle.interests,
    lifestyle.groceryHabit,
    lifestyle.homeEnvironment,
    ...lifestyle.cuisines.map((cuisine) => `${cuisine} food · bonus`),
  ].filter(Boolean);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function updateWeight(dimensionKey, weight) {
    setForm((f) => ({ ...f, priorityWeights: { ...f.priorityWeights, [dimensionKey]: weight } }));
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
      pet_details: form.has_pet
        ? { type: form.pet_type || 'other', notes: form.pet_details || null }
        : null,
      needs_parking: form.needs_parking,
      monthly_budget: toNumberOrNull(form.monthly_budget),
      movein_budget: toNumberOrNull(form.movein_budget),
      must_haves: form.must_haves.split(',').map((s) => s.trim()).filter(Boolean),
      avoid_conditions: form.avoid_conditions.split(',').map((s) => s.trim()).filter(Boolean),
      priorities: [
        ...PRIORITY_DIMENSIONS.map((d) => ({ dimension: d.key, weight: form.priorityWeights[d.key] })),
        { dimension: 'movein_affordability', weight: form.priorityWeights.monthly_affordability },
        ...form.otherPriorities,
      ],
      detail_level: form.detail_level,
      free_text_notes: form.free_text_notes || null,
      confirmed,
    };
  }

  async function handleSave(confirmed) {
    setSaving(true);
    setSaveError('');
    try {
      await onSave(buildPayload(confirmed));
    } catch (error) {
      setSaveError(error.message || 'Could not save your priorities.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid sm:grid-cols-2 gap-4">
      <ProfileCard icon="dollar" color="zest" title="Housing budgets">
        <div className="flex gap-2">
          <input className={`${fieldClass()} w-1/2`} type="number"
            placeholder="Total monthly $" value={form.monthly_budget} onChange={(e) => update('monthly_budget', e.target.value)} />
          <input className={`${fieldClass()} w-1/2`} type="number"
            placeholder="Move-in cash $" value={form.movein_budget} onChange={(e) => update('movein_budget', e.target.value)} />
        </div>
      </ProfileCard>

      <ProfileCard icon="laundry" color="coral" title="Must-haves">
        <input className={fieldClass()}
          placeholder="Comma separated, e.g. laundry, parking"
          value={form.must_haves} onChange={(e) => update('must_haves', e.target.value)} />
      </ProfileCard>

      <ProfileCard icon="transit" color="signal" title="Commute" className="sm:col-span-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            className={`${fieldClass()} sm:flex-1`}
            placeholder="Main commute destination"
            value={form.commute_destination_address}
            onChange={(e) => update('commute_destination_address', e.target.value)}
          />
          <select
            className={fieldClass('sm:w-56')}
            value={form.commute_mode}
            onChange={(e) => update('commute_mode', e.target.value)}
          >
            <option value="">Travel mode not set</option>
            {COMMUTE_MODES.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
      </ProfileCard>

      <ProfileCard icon="heart" color="coral" title="Vibe" className="sm:col-span-2" actionLabel="Used in comparison">
        <p className="text-xs text-ink/60 mb-2">These choices decide which nearby places Rae checks around each listing.</p>
        {lifestyleLabels.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {lifestyleLabels.map((label) => (
              <span key={label} className="rounded-full bg-cream border border-ink/20 px-2.5 py-1 text-xs font-semibold text-ink/70">
                {label}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink/60">No Vibe preferences saved.</p>
        )}
      </ProfileCard>

      <ProfileCard icon="match" color="iris" title="What matters most" className="sm:col-span-2">
        <p className="text-xs text-ink/60 mb-3">How much should each of these weigh in your fit score? 1 star = barely matters, 5 stars = matters a lot.</p>
        <div className="space-y-3">
          {PRIORITY_DIMENSIONS.map((d) => (
            <div key={d.key} className="flex items-center gap-3">
              <IconBadge icon={d.icon} color={d.color} size={26} />
              <span className="text-sm font-semibold w-28 shrink-0">{d.label}</span>
              <div className="flex gap-0.5" role="group" aria-label={`${d.label} priority`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => updateWeight(d.key, n)}
                    aria-label={`${d.label}: set to ${n} out of 5`}
                    aria-pressed={n <= form.priorityWeights[d.key]}
                    className="grid h-8 w-8 place-items-center rounded-full text-xl text-signal transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                  >
                    {n <= form.priorityWeights[d.key] ? '★' : '☆'}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </ProfileCard>

      {!showMore && (
        <button
          type="button"
          onClick={() => setShowMore(true)}
          className="sm:col-span-2 text-sm font-semibold text-signal hover:underline text-left"
        >
          + Household, conditions to avoid, and other details
        </button>
      )}

      {showMore && (
        <>
          <ProfileCard icon="home" color="iris" title="Household">
            <div className="flex gap-2">
              <input className={`${fieldClass()} w-1/3`} type="number"
                placeholder="Adults" value={form.adults} onChange={(e) => update('adults', e.target.value)} />
              <input className={`${fieldClass()} w-1/3`} type="number"
                placeholder="Kids" value={form.kids} onChange={(e) => update('kids', e.target.value)} />
              <input className={`${fieldClass()} w-1/3`} type="number"
                placeholder="Roommates" value={form.roommates} onChange={(e) => update('roommates', e.target.value)} />
            </div>
            <div className="flex gap-6 mt-3">
              <label className="flex items-center gap-2 text-sm text-ink/80 font-medium">
                <input type="checkbox" checked={form.has_pet} onChange={(e) => update('has_pet', e.target.checked)} />
                Has a pet
              </label>
              <label className="flex items-center gap-2 text-sm text-ink/80 font-medium">
                <input type="checkbox" checked={form.needs_parking} onChange={(e) => update('needs_parking', e.target.checked)} />
                Needs parking
              </label>
            </div>
            {form.has_pet && (
              <div className="grid grid-cols-1 sm:grid-cols-[9rem_1fr] gap-2 mt-2">
                <select
                  className={fieldClass()}
                  value={form.pet_type}
                  onChange={(e) => update('pet_type', e.target.value)}
                >
                  <option value="cat">Cat</option>
                  <option value="dog">Dog</option>
                  <option value="other">Other / multiple</option>
                </select>
                <input
                  className={fieldClass()}
                  placeholder="Number, size, breed, or other details"
                  value={form.pet_details}
                  onChange={(e) => update('pet_details', e.target.value)}
                />
              </div>
            )}
          </ProfileCard>

          <ProfileCard icon="moon" color="signal" title="Conditions to avoid">
            <input className={fieldClass()}
              placeholder="Comma separated, e.g. walk-up, ground floor"
              value={form.avoid_conditions} onChange={(e) => update('avoid_conditions', e.target.value)} />
          </ProfileCard>

          <ProfileCard icon="wallet" color="zest" title="Detail level">
            <select className={fieldClass('w-full')}
              value={form.detail_level} onChange={(e) => update('detail_level', e.target.value)}>
              {DETAIL_LEVELS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </ProfileCard>

          <ProfileCard icon="heart" color="coral" title="Anything else you told us">
            <textarea className={fieldClass()} rows={2}
              value={form.free_text_notes} onChange={(e) => update('free_text_notes', e.target.value)} />
          </ProfileCard>
        </>
      )}

      <div className="sm:col-span-2 flex flex-wrap items-center gap-3 pt-2">
        {saveError && <p role="alert" className="w-full text-sm font-semibold text-coral">{saveError}</p>}
        {embedded ? (
          <RLButton onClick={() => handleSave(true)} disabled={saving}>
            {saving ? 'Refreshing results...' : 'Save & refresh results'}
          </RLButton>
        ) : (
          <>
            <RLButton onClick={() => handleSave(true)} disabled={saving}>
              {saving ? 'Saving...' : 'Confirm'}
            </RLButton>
            <RLButton variant="secondary" onClick={() => handleSave(false)} disabled={saving}>
              Save Edits
            </RLButton>
          </>
        )}
        {onKeepTalking && (
          <button
            onClick={onKeepTalking}
            className="text-sm px-4 py-2 rounded-full text-ink/60 hover:underline font-semibold"
          >
            {embedded ? 'Edit the 7 answers' : 'Keep Talking to Rae'}
          </button>
        )}
      </div>
    </div>
  );
}

function ProfileCard({ icon, color, title, children, className = '', actionLabel = 'Edit' }) {
  return (
    <div className={`bg-cream-raised border-2 border-ink rounded-2xl p-4 ${className}`}>
      <div className="flex items-center gap-2.5 mb-3">
        <IconBadge icon={icon} color={color} size={30} />
        <p className="font-display font-bold text-sm">{title}</p>
        <span className="ml-auto text-[10px] font-bold uppercase tracking-wide text-ink/40">{actionLabel}</span>
      </div>
      {children}
    </div>
  );
}

function fieldClass(extra = 'w-full') {
  return `${extra} border-2 border-ink bg-cream rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:border-signal`;
}
