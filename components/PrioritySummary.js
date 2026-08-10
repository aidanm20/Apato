'use client';

function money(value) {
  return `$${Number(value).toLocaleString('en-US')}`;
}

function fieldName(field) {
  return {
    monthly_rent: 'Monthly cost',
    commute: 'Commute',
    elevator: 'Elevator',
    laundry: 'Laundry',
  }[field] ?? field;
}

function requirementValue(requirement) {
  if (requirement.field === 'elevator') return requirement.desired_value ? 'Needed' : 'Avoid';
  if (requirement.field === 'laundry') return requirement.desired_value === 'in_unit' ? 'In-unit' : String(requirement.desired_value ?? 'Preferred');
  return requirement.label;
}

function preferenceValue(preference) {
  if (preference.preferred === 'balanced') return `${fieldName(preference.left)} ≈ ${fieldName(preference.right)}`;
  const other = preference.preferred === preference.left ? preference.right : preference.left;
  return `${fieldName(preference.preferred)} over ${fieldName(other)}`;
}

export default function PrioritySummary({ profile, observations = [], updated = false }) {
  const requirements = profile?.structured_requirements ?? [];
  const preferences = profile?.pairwise_preferences ?? [];
  const hasProfile = profile?.monthly_budget || profile?.commute_destination || requirements.length || preferences.length;

  return (
    <aside className={`mt-7 text-left rounded-2xl border-2 border-ink bg-cream-raised p-4 shadow-[var(--shadow-sticker)] transition ${updated ? 'ring-4 ring-signal/25' : ''}`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="font-display font-bold text-base">What Rae is using</h2>
        <span className="text-[11px] font-bold uppercase tracking-wide text-ink/45">Live profile</span>
      </div>

      {!hasProfile && <p className="text-sm text-ink/55">Tell Rae what matters; this updates as you talk.</p>}

      <div className="flex flex-wrap gap-2">
        {profile?.monthly_budget && <span className="rounded-full border-2 border-ink bg-zest px-3 py-1.5 text-xs font-bold">Budget · {money(profile.monthly_budget)}</span>}
        {profile?.commute_destination && <span className="rounded-full border-2 border-ink bg-zest px-3 py-1.5 text-xs font-bold">Commute · {profile.commute_destination}</span>}
        {requirements.map((requirement) => (
          <span key={requirement.id} className="rounded-full border-2 border-ink bg-cream px-3 py-1.5 text-xs font-bold">
            {fieldName(requirement.field)} · {requirementValue(requirement)} · {requirement.strength === 'firm' ? 'Must-have' : 'Flexible'}
          </span>
        ))}
        {preferences.map((preference) => (
          <span key={preference.id} className="rounded-full border-2 border-ink bg-cream px-3 py-1.5 text-xs font-bold">
            {preferenceValue(preference)}
          </span>
        ))}
      </div>

      {observations.length > 0 && (
        <div className="mt-4 border-t-2 border-ink/15 pt-3 space-y-1.5">
          {observations.map((observation) => <p key={observation} className="text-xs leading-relaxed text-ink/65">{observation}</p>)}
        </div>
      )}
    </aside>
  );
}
