export const HOME_PREFERENCE_BUCKETS = [
  { id: 'must_avoid', label: 'I won’t accept', hint: 'This is a hard no', emoji: '🚫', color: 'coral' },
  { id: 'prefer_avoid', label: 'I’d rather avoid', hint: 'Not ideal, but flexible', emoji: '😕', color: 'zest' },
  { id: 'nice_to_have', label: 'I’d like', hint: 'This would be a plus', emoji: '✨', color: 'signal' },
  { id: 'must_have', label: 'I really want', hint: 'It needs to be there', emoji: '💜', color: 'iris' },
];

export const HOME_WANT_OPTIONS = [
  { icon: 'laundry', label: 'In-unit laundry' },
  { icon: 'air_conditioning', label: 'Air conditioning' },
  { icon: 'dishwasher', label: 'Dishwasher' },
  { icon: 'outdoor_space', label: 'Outdoor space' },
  { icon: 'natural_light', label: 'Bright natural light' },
  { icon: 'secure_entry', label: 'Doorman / secure entry' },
];

export const HOME_AVOID_OPTIONS = [
  { icon: 'walk_up', label: 'Walk-up' },
  { icon: 'shared_laundry', label: 'Shared laundry' },
  { icon: 'basement', label: 'Basement / ground floor' },
  { icon: 'loud_inside', label: 'Loud inside the apartment' },
  { icon: 'far_transit', label: 'Long walk to transit' },
  { icon: 'broker_fee', label: 'Broker fee' },
];

export const HOME_PREFERENCE_OPTIONS = [...HOME_WANT_OPTIONS, ...HOME_AVOID_OPTIONS];

const VALID_BUCKETS = new Set(HOME_PREFERENCE_BUCKETS.map((bucket) => bucket.id));
const VALID_LABELS = new Set(HOME_PREFERENCE_OPTIONS.map((option) => option.label));
const LEGACY_LABELS = {
  'Busy or noisy street': 'Loud inside the apartment',
};

export function normalizeHomePreferences(value = {}) {
  value = value ?? {};
  const input = value.ratings && typeof value.ratings === 'object' ? value.ratings : value;
  const ratings = {};
  for (const [label, bucket] of Object.entries(input ?? {})) {
    const normalizedLabel = LEGACY_LABELS[label] ?? label;
    if (VALID_LABELS.has(normalizedLabel) && VALID_BUCKETS.has(bucket)) ratings[normalizedLabel] = bucket;
  }
  return { ratings };
}

export function homePreferenceLists(value = {}) {
  const { ratings } = normalizeHomePreferences(value);
  const lists = Object.fromEntries(HOME_PREFERENCE_BUCKETS.map((bucket) => [bucket.id, []]));
  for (const [label, bucket] of Object.entries(ratings)) lists[bucket].push(label);
  return lists;
}

// Older deployed databases may not have the dedicated home_preferences
// column. In that case the setup flow stores the same four-bucket choices as
// tagged priority rows so the answers still round-trip without a migration.
export function homePreferencesFromProfile(profile = {}) {
  const explicit = normalizeHomePreferences(profile?.home_preferences);
  if (Object.keys(explicit.ratings).length) return explicit;
  const ratings = {
    ...Object.fromEntries((profile?.must_haves ?? []).map((label) => [label, 'must_have'])),
    ...Object.fromEntries((profile?.avoid_conditions ?? []).map((label) => [label, 'must_avoid'])),
  };
  for (const priority of profile?.priorities ?? []) {
    if (priority.source !== 'home_priority_setup') continue;
    ratings[priority.label ?? priority.dimension] = priority.preference_bucket;
  }
  return normalizeHomePreferences(ratings);
}

export function homePreferenceStrength(profile = {}, patterns = []) {
  const { ratings } = homePreferencesFromProfile(profile);
  const matches = Object.entries(ratings).filter(([label]) => patterns.some((pattern) => pattern.test(label)));
  if (matches.some(([, bucket]) => ['must_have', 'must_avoid'].includes(bucket))) return 4;
  if (matches.some(([, bucket]) => ['nice_to_have', 'prefer_avoid'].includes(bucket))) return 2;
  return null;
}
