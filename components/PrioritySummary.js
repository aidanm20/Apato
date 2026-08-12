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
  if (requirement.kind === 'dealbreaker') return 'Hard no';
  if (requirement.field === 'elevator') return requirement.strength === 'firm' ? 'Must-have' : 'Preferred';
  if (requirement.field === 'laundry' && requirement.desired_value === 'in_unit') {
    return requirement.strength === 'firm' ? 'In-unit · Must-have' : 'In-unit preferred';
  }
  return requirement.strength === 'firm' ? 'Must-have' : 'Preferred';
}

function preferenceValue(preference) {
  if (preference.preferred === 'balanced') return `${fieldName(preference.left)} ≈ ${fieldName(preference.right)}`;
  const other = preference.preferred === preference.left ? preference.right : preference.left;
  return `${fieldName(preference.preferred)} over ${fieldName(other)}`;
}

function rowKey(label) {
  return String(label).toLowerCase().replace(/\bonly\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function rowsFromProfile(profile) {
  const rows = new Map();
  const add = (label, value) => rows.set(rowKey(label), { label, value });

  if (profile?.monthly_budget) add('Total monthly budget', `Up to ${money(profile.monthly_budget)}`);
  if (profile?.free_text_notes) {
    add('Budget context', profile.free_text_notes.replace(/^Monthly housing budget context:\s*/i, ''));
  }
  if (profile?.commute_destination) add('Commute', profile.commute_destination);
  for (const item of profile?.must_haves ?? []) add(item, 'Must-have');
  for (const item of profile?.avoid_conditions ?? []) add(item, 'Hard no');
  for (const requirement of profile?.structured_requirements ?? []) {
    add(requirement.label || fieldName(requirement.field), requirementValue(requirement));
  }
  for (const preference of profile?.pairwise_preferences ?? []) {
    add(`${fieldName(preference.left)} vs ${fieldName(preference.right)}`, preferenceValue(preference));
  }

  return [...rows.values()];
}

export default function PrioritySummary({ profile, updated = false }) {
  const rows = rowsFromProfile(profile);

  return (
    <aside className={`mt-7 text-left rounded-2xl border-2 border-ink bg-cream-raised p-4 shadow-[var(--shadow-sticker)] transition ${updated ? 'ring-4 ring-signal/25' : ''}`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="font-display font-bold text-base">What Rae is using</h2>
        <span className="text-[11px] font-bold uppercase tracking-wide text-ink/45">Live profile</span>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-ink/55">Your priorities will appear here and update as you talk.</p>
      ) : (
        <dl className="divide-y-2 divide-ink/10 border-t-2 border-ink/10">
          {rows.map((row) => (
            <div key={`${row.label}-${row.value}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-4 py-2.5 text-sm">
              <dt className="font-bold text-ink/70">{row.label}</dt>
              <dd className="text-right font-semibold text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </aside>
  );
}
