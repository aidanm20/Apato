import { haversineMeters } from '@/lib/geo';
import { homePreferencesFromProfile } from '@/lib/homePreferences';
import { selectedRequirementChecks } from '@/lib/requirementVerification';

export const SCORING_VERSION = 9;
export const FIRM_PENALTY = -20;
export const DEALBREAKER_PENALTY = -30;
export const PENALTY_CAP = -60;

// Keep core decision drivers structurally stronger than discretionary
// home and nearby-amenity preferences at the same stated importance.
const CORE_WEIGHT_MULTIPLIER = 1.6;

const CORE_KEYWORDS = {
  monthly_affordability: ['monthly_affordability', 'rent', 'cost', 'afford', 'budget', 'price', 'monthly'],
  movein_affordability: ['movein_affordability', 'move-in', 'movein', 'move in', 'upfront', 'deposit', 'cash'],
  commute: ['commute', 'transit', 'travel', 'drive'],
  space: ['space', 'size', 'sqft', 'square', 'room'],
  day_to_day: ['day_to_day', 'vibe', 'day-to-day', 'daily life', 'lifestyle'],
};

export const DIMENSION_LABEL = {
  monthly_affordability: 'Monthly cost',
  movein_affordability: 'Move-in cost',
  commute: 'Commute',
  space: 'Space',
  day_to_day: 'Vibe',
};

export function labelForDimension(key, dims = {}) {
  return dims[key]?.label ?? DIMENSION_LABEL[key] ?? key.replace(/^amenity_/, '').replace(/^home_/, '').replaceAll('_', ' ');
}

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function number(value) {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function money(value) {
  return value == null ? 'Unknown' : `$${Math.round(value).toLocaleString('en-US')}`;
}

function priorityWeight(profile, key, fallback) {
  const keywords = CORE_KEYWORDS[key] ?? [key];
  const match = (profile?.priorities ?? []).find((priority) => {
    const text = `${priority.dimension ?? ''} ${priority.label ?? ''}`.toLowerCase();
    return keywords.some((keyword) => text.includes(keyword));
  });
  return clamp(number(match?.weight) ?? fallback, 1, 5);
}

function pairwiseWeight(profile, field, base) {
  let adjustment = 0;
  for (const preference of profile?.pairwise_preferences ?? []) {
    if (![preference.left, preference.right].includes(field)) continue;
    if (preference.preferred === field) adjustment += 0.5;
    else if (preference.preferred !== 'balanced') adjustment -= 0.5;
  }
  return clamp(base + clamp(adjustment, -0.5, 0.5), 1, 5);
}

function preferenceNumber(profile, id) {
  return number(profile?.structured_requirements?.find((item) => item.id === id)?.desired_value);
}

export function monthlyAffordabilityScore(summary, profile) {
  const maximum = number(profile?.monthly_budget);
  const monthlyMax = number(summary?.monthlyMax);
  if (!maximum || monthlyMax == null) return null;
  const comfortable = Math.min(preferenceNumber(profile, 'comfortable_monthly_budget') ?? maximum, maximum);
  if (monthlyMax <= comfortable) return 100;
  if (monthlyMax <= maximum) return clamp(100 - ((monthlyMax - comfortable) / Math.max(1, maximum - comfortable)) * 30);
  return clamp(70 - ((monthlyMax - maximum) / Math.max(1, maximum * 0.15)) * 70);
}

function moveInScore(summary, budget) {
  const maximum = number(summary?.moveInMax);
  if (maximum == null || !budget) return null;
  return maximum <= budget ? 100 : clamp(100 - ((maximum - budget) / budget) * 150);
}

export function commuteFitScore(commute, profile) {
  const duration = number(commute?.durationMinutes ?? commute?.duration_minutes);
  if (duration == null) return null;
  const target = preferenceNumber(profile, 'commute_target');
  return target == null ? clamp(100 - duration * 2) : clamp(100 - Math.max(0, duration - target) * 2);
}

function reliableCommute(commute, profile) {
  const duration = number(commute?.durationMinutes ?? commute?.duration_minutes);
  if (duration == null) return null;
  if (profile?.commute_mode !== 'transit') return duration;
  return commute?.provider === 'google_routes' || commute?.mode === 'transit_google' ? duration : null;
}

function explicitSpacePriority(profile) {
  return (profile?.priorities ?? []).some((priority) => {
    const text = `${priority.dimension ?? ''} ${priority.label ?? ''}`.toLowerCase();
    return CORE_KEYWORDS.space.some((keyword) => text.includes(keyword));
  });
}

function spaceScore(property, properties) {
  const sizes = properties.map((item) => number(item.sqft)).filter((value) => value != null);
  const mine = number(property.sqft);
  if (mine == null) return null;
  if (sizes.length < 2 || Math.min(...sizes) === Math.max(...sizes)) return 50;
  return clamp(((mine - Math.min(...sizes)) / (Math.max(...sizes) - Math.min(...sizes))) * 100);
}

function fact(property, key) {
  const item = property?.fact_states?.[key];
  if (!item || !['confirmed_present', 'confirmed_absent', 'estimated'].includes(item.status) || item.value == null) return null;
  return item.value;
}

function confirmedFact(property, key) {
  const item = property?.fact_states?.[key];
  if (!item || !['confirmed_present', 'confirmed_absent'].includes(item.status) || item.value == null) return null;
  return item.value;
}

const SOFT_HOME_RULES = {
  'In-unit laundry': { key: 'laundry', score: (value) => ({ in_unit: 100, shared: 55, none: 15 }[value] ?? null) },
  'Air conditioning': { key: 'air_conditioning', score: (value) => value ? 100 : 20 },
  Dishwasher: { key: 'dishwasher', score: (value) => value ? 100 : 20 },
  'Outdoor space': { key: 'outdoor_space', score: (value) => value ? 100 : 30 },
  'Bright natural light': { key: 'natural_light', score: (value) => value ? 100 : 25 },
  'Doorman / secure entry': { key: 'secure_entry', score: (value) => value ? 100 : 35 },
  'Walk-up': { key: 'elevator', score: (value) => value ? 100 : 20 },
  'Shared laundry': { key: 'laundry', score: (value) => value === 'shared' ? 20 : 100 },
  'Basement / ground floor': { key: 'below_grade', score: (value) => value ? 20 : 100 },
  'Loud inside the apartment': { key: 'quiet_enough', score: (value) => value ? 100 : 20 },
  'Long walk to transit': { key: 'transit_access', score: (value) => value ? 100 : 20 },
  'Broker fee': { key: 'broker_fee', score: (value) => number(value) > 0 || value === true ? 20 : 100 },
};

function safeKey(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function scoreAmenity(property, list) {
  if (list === undefined) return null;
  if (!list.length) return 20;
  const distances = list.map((item) => haversineMeters(property.lat, property.lng, item.lat, item.lng)).filter((value) => value != null);
  if (!distances.length) return 40;
  const nearest = Math.min(...distances);
  return nearest <= 400 ? 100 : nearest <= 800 ? 80 : nearest <= 1600 ? 60 : 35;
}

function duplicatesCommute(category) {
  const key = String(category?.key ?? category?.type ?? '').toLowerCase();
  const label = String(category?.label ?? '').toLowerCase();
  return category?.type === 'transit_station'
    || /(^|_)(transit|subway|train)(_|$)/.test(key)
    || /^(transit|subway|train)( access)?$/.test(label);
}

function commonDayToDayKeys(properties, vibeFits) {
  if (!properties.length) return [];
  const perProperty = properties.map((property) => new Set(
    (vibeFits?.[property.id]?.evidence ?? [])
      .filter((item) => item.role !== 'bonus' && item.role !== 'context' && number(item.score) != null)
      .map((item) => item.category_key),
  ));
  return [...perProperty[0]].filter((key) => perProperty.every((set) => set.has(key)));
}

function dayToDayDimension(propertyId, vibeFits, commonKeys, weight) {
  if (!commonKeys.length) return null;
  const evidence = (vibeFits?.[propertyId]?.evidence ?? []).filter((item) => commonKeys.includes(item.category_key));
  if (evidence.length !== commonKeys.length || evidence.some((item) => number(item.score) == null)) return null;
  const total = evidence.reduce((sum, item) => sum + Math.max(1, number(item.importance) ?? 1), 0);
  const score = evidence.reduce((sum, item) => sum + number(item.score) * Math.max(1, number(item.importance) ?? 1), 0) / total;
  return {
    score,
    weight,
    raw_value: Object.fromEntries(evidence.map((item) => [item.category_key, item.score])),
    display_value: evidence.map((item) => item.label).join(' + '),
    source: { type: 'verified_nearby_places', categories: evidence.map((item) => ({ key: item.category_key, label: item.label, evidence_id: item.id })) },
  };
}

function requirementType(profile, id, fallback = 'firm') {
  const requirement = (profile?.structured_requirements ?? []).find((item) => item.id === id);
  return requirement?.kind === 'dealbreaker' || requirement?.strength === 'dealbreaker' ? 'dealbreaker' : fallback;
}

function conditionValue(property, profile, context, field) {
  if (field === 'monthly_rent') return number(context.costSummaryByPropertyId?.[property.id]?.monthlyMax);
  if (field === 'commute') return reliableCommute(context.commuteByPropertyId?.[property.id], profile);
  return confirmedFact(property, field);
}

function conditionMatches(property, profile, context, condition) {
  if (!condition?.field) return true;
  const left = conditionValue(property, profile, context, condition.field);
  if (left == null) return false;
  const right = condition.value;
  if (condition.operator === 'equals') return left === right;
  if (condition.operator === 'lt') return Number(left) < Number(right);
  if (condition.operator === 'lte') return Number(left) <= Number(right);
  if (condition.operator === 'gt') return Number(left) > Number(right);
  return Number(left) >= Number(right);
}

function structuredRequirementModifier(property, profile, context, requirement) {
  const value = conditionValue(property, profile, context, requirement.field);
  const type = requirement.kind === 'dealbreaker' ? 'dealbreaker' : 'firm';
  if (value == null) return { requirement_id: requirement.id, type, label: requirement.label, nominal_amount: 0, applied_amount: 0, evidence: `${requirement.label} is not confirmed`, status: 'unknown' };
  const exception = (requirement.exceptions ?? []).some((item) => {
    if (!conditionMatches(property, profile, context, item.when)) return false;
    return ['monthly_rent', 'commute'].includes(requirement.field)
      ? Number(value) <= Number(item.allowed_value)
      : value === item.allowed_value;
  });
  if (exception) return null;
  const conflicts = requirement.kind === 'dealbreaker'
    ? (requirement.prohibited_values ?? []).some((item) => item === value)
    : ['monthly_rent', 'commute'].includes(requirement.field)
      ? Number(value) > Number(requirement.desired_value)
      : value !== requirement.desired_value;
  return conflicts ? modifier({ id: requirement.id, type, label: requirement.label, status: 'conflicts', evidence: `${requirement.field}: ${String(value)}` }) : null;
}

function modifier({ id, type, label, status, evidence }) {
  const nominal = type === 'dealbreaker' ? DEALBREAKER_PENALTY : FIRM_PENALTY;
  return { requirement_id: id, type, label, nominal_amount: nominal, applied_amount: 0, evidence: evidence ?? null, status };
}

function budgetModifier(propertyId, profile, context, property) {
  const maximum = number(profile?.monthly_budget);
  if (!maximum) return null;
  const summary = context.costSummaryByPropertyId?.[propertyId];
  const items = context.costLineItemsByPropertyId?.[propertyId] ?? [];
  const monthlyMax = number(summary?.monthlyMax);
  const unknownItems = items.filter((item) => item.category === 'monthly' && ['needs_confirmation', 'estimated', 'based_on_needs'].includes(item.source));
  const unknownRent = unknownItems.some((item) => /^(?:listed\s+)?rent$|monthly rent/i.test(item.label ?? ''));
  const safetyBuffer = Math.max(500, maximum * 0.15);
  const uncertaintyCouldReachLimit = unknownItems.length > 0 && maximum - (monthlyMax ?? maximum) < safetyBuffer;
  if (monthlyMax == null || unknownRent || uncertaintyCouldReachLimit) {
    return { requirement_id: 'monthly_budget', type: requirementType(profile, 'monthly_budget'), label: `Stay at or below ${money(maximum)}/mo`, nominal_amount: 0, applied_amount: 0, evidence: monthlyMax == null ? 'Monthly total is unavailable' : `${money(monthlyMax)}/mo includes unconfirmed costs`, status: 'unknown' };
  }
  if (monthlyMax <= maximum) return null;
  const budgetRequirement = (profile?.structured_requirements ?? []).find((item) => item.id === 'monthly_budget');
  const exceptionApplies = (budgetRequirement?.exceptions ?? []).some((item) => (
    monthlyMax <= Number(item.allowed_value) && conditionMatches(property, profile, context, item.when)
  ));
  if (exceptionApplies) return null;
  return modifier({ id: 'monthly_budget', type: requirementType(profile, 'monthly_budget'), label: `Exceeds ${money(maximum)}/mo maximum`, status: 'conflicts', evidence: `${money(monthlyMax)}/mo verified maximum` });
}

function preferenceConflictLabel(check) {
  const preference = check.label.toLowerCase();
  return check.kind === 'must_have'
    ? `${check.message}, so it doesn’t meet your ${preference} must-have`
    : `${check.message}, which conflicts with your ${preference} dealbreaker`;
}

function homeRequirementModifiers(property, profile) {
  const activeChecks = selectedRequirementChecks(property, profile)
    .filter((check) => ['conflicts', 'unknown'].includes(check.status));
  const groups = new Map();

  for (const check of activeChecks) {
    // Multiple preferences can describe the same underlying listing fact. A
    // shared-laundry fact, for example, can violate both an in-unit must-have
    // and a no-shared-laundry dealbreaker, but it should affect the score once.
    const key = check.field ? `field:${check.field}` : `item:${safeKey(check.label)}`;
    groups.set(key, [...(groups.get(key) ?? []), check]);
  }

  return [...groups.entries()].map(([key, checks]) => {
    const strongest = [...checks].sort((left, right) => {
      if (left.status !== right.status) return left.status === 'conflicts' ? -1 : 1;
      if (left.kind !== right.kind) return left.kind === 'dealbreaker' ? -1 : 1;
      return 0;
    })[0];
    const type = strongest.kind === 'dealbreaker' ? 'dealbreaker' : 'firm';
    const id = `home:${safeKey(key)}`;
    if (strongest.status === 'conflicts') {
      return { ...modifier({ id, type, label: preferenceConflictLabel(strongest), status: 'conflicts', evidence: strongest.message }), preference_label: strongest.label };
    }
    return { requirement_id: id, type, label: strongest.message, preference_label: strongest.label, nominal_amount: 0, applied_amount: 0, evidence: strongest.message, status: 'unknown' };
  });
}

function requirementModifiers(property, profile, context) {
  const result = [];
  const seen = new Set();
  const push = (item) => {
    if (!item || seen.has(item.requirement_id)) return;
    seen.add(item.requirement_id);
    result.push(item);
  };
  push(budgetModifier(property.id, profile, context, property));
  for (const item of homeRequirementModifiers(property, profile)) push(item);
  for (const requirement of profile?.structured_requirements ?? []) {
    if (requirement.strength !== 'firm' || ['monthly_budget', 'comfortable_monthly_budget', 'commute_skipped'].includes(requirement.id) || String(requirement.id).startsWith('wizard_')) continue;
    push(structuredRequirementModifier(property, profile, context, requirement));
  }
  if (profile?.has_pet) {
    const policy = String(property.pet_policy ?? '').toLowerCase();
    if (!policy) push({ requirement_id: 'pet_policy', type: requirementType(profile, 'pet_policy'), label: 'Pet policy', nominal_amount: 0, applied_amount: 0, evidence: 'Pet permission is not confirmed', status: 'unknown' });
    else if (/no pets|not allowed|prohibited/.test(policy)) push(modifier({ id: 'pet_policy', type: requirementType(profile, 'pet_policy'), label: 'Pet policy does not allow this pet', status: 'conflicts', evidence: property.pet_policy }));
  }
  if (profile?.needs_parking && (profile?.parking_preferences?.type ?? 'on_site_required') === 'on_site_required') {
    const parking = String(property.parking_info ?? '').toLowerCase();
    if (!parking) push({ requirement_id: 'parking', type: requirementType(profile, 'parking'), label: 'Required on-site parking', nominal_amount: 0, applied_amount: 0, evidence: 'Parking is not confirmed', status: 'unknown' });
    else if (/no parking|not available|none/.test(parking)) push(modifier({ id: 'parking', type: requirementType(profile, 'parking'), label: 'Required on-site parking is unavailable', status: 'conflicts', evidence: property.parking_info }));
  }
  let remaining = Math.abs(PENALTY_CAP);
  for (const item of result.filter((entry) => entry.status === 'conflicts')) {
    const applied = Math.min(Math.abs(item.nominal_amount), remaining);
    item.applied_amount = -applied;
    remaining -= applied;
  }
  return result;
}

function confidence(property, items) {
  const unresolved = items.filter((item) => item.source === 'needs_confirmation').length;
  const missing = property.missing_fields?.length ?? 0;
  return unresolved <= 1 && missing <= 2 ? 'high' : unresolved >= 4 || missing >= 6 ? 'low' : 'medium';
}

function descriptor(score, weight, rawValue, displayValue, source, label) {
  return { score, weight, raw_value: rawValue, display_value: displayValue, source, ...(label ? { label } : {}) };
}

export function computePriorityFit(properties, profile = {}, context = {}) {
  const candidates = Object.fromEntries(properties.map((property) => [property.id, {}]));
  const dayKeys = commonDayToDayKeys(properties, context.vibeFitsByPropertyId ?? {});
  const hasCommute = profile?.commute_destination_address || profile?.commute_destination;
  const commuteSkipped = (profile?.structured_requirements ?? []).some((item) => item.id === 'commute_skipped');
  const hasCommuteDimension = Boolean(hasCommute) && !commuteSkipped;
  const includeCommute = Boolean(hasCommute) && !commuteSkipped
    && properties.every((property) => reliableCommute(context.commuteByPropertyId?.[property.id], profile) != null);

  for (const property of properties) {
    const dims = candidates[property.id];
    const summary = context.costSummaryByPropertyId?.[property.id];
    const costItems = context.costLineItemsByPropertyId?.[property.id] ?? [];
    const monthlyReliable = !costItems.some((item) => (
      item.category === 'monthly'
      && item.source === 'needs_confirmation'
      && /^(?:listed\s+)?rent$|monthly rent/i.test(item.label ?? '')
    ));
    const moveInReliable = !costItems.some((item) => item.category === 'movein' && item.source === 'needs_confirmation');
    if (number(profile?.monthly_budget)) dims.monthly_affordability = descriptor(monthlyReliable ? monthlyAffordabilityScore(summary, profile) : null, CORE_WEIGHT_MULTIPLIER * pairwiseWeight(profile, 'monthly_rent', priorityWeight(profile, 'monthly_affordability', 3)), summary?.monthlyMax ?? null, money(summary?.monthlyMax), { type: 'cost_summary', field: 'monthlyMax' });
    if (number(profile?.movein_budget)) dims.movein_affordability = descriptor(moveInReliable ? moveInScore(summary, number(profile.movein_budget)) : null, CORE_WEIGHT_MULTIPLIER * priorityWeight(profile, 'movein_affordability', 3), summary?.moveInMax ?? null, money(summary?.moveInMax), { type: 'cost_summary', field: 'moveInMax' });
    if (hasCommute && !commuteSkipped) {
      const commute = context.commuteByPropertyId?.[property.id];
      const duration = reliableCommute(commute, profile);
      dims.commute = descriptor(duration == null ? null : commuteFitScore({ durationMinutes: duration }, profile), CORE_WEIGHT_MULTIPLIER * pairwiseWeight(profile, 'commute', priorityWeight(profile, 'commute', 3)), duration, duration == null ? 'Unavailable' : `${Math.round(duration)} min`, { type: 'route', provider: commute?.provider ?? commute?.mode });
      if (!includeCommute) dims.commute.score = duration == null ? null : dims.commute.score;
    }
    if (explicitSpacePriority(profile)) dims.space = descriptor(spaceScore(property, properties), CORE_WEIGHT_MULTIPLIER * priorityWeight(profile, 'space', 3), number(property.sqft), property.sqft == null ? 'Unknown' : `${Math.round(property.sqft).toLocaleString('en-US')} sq ft`, { type: 'listing', field: 'sqft' });
    const day = dayToDayDimension(property.id, context.vibeFitsByPropertyId, dayKeys, priorityWeight(profile, 'day_to_day', 3));
    const hasLifestyle = Boolean(profile?.lifestyle_preferences?.interests?.length || profile?.lifestyle_preferences?.grocery_habit || (profile?.priorities ?? []).some((item) => item.source === 'lifestyle_wizard'));
    if (day || hasLifestyle) dims.day_to_day = day ?? descriptor(null, priorityWeight(profile, 'day_to_day', 3), null, 'Not enough verified common data', { type: 'verified_nearby_places', categories: [] });

    for (const [label, bucket] of Object.entries(homePreferencesFromProfile(profile).ratings)) {
      if (!['nice_to_have', 'prefer_avoid'].includes(bucket)) continue;
      const rule = SOFT_HOME_RULES[label];
      if (!rule) continue;
      const value = fact(property, rule.key);
      dims[`home_${safeKey(label)}`] = descriptor(value == null ? null : rule.score(value), 2, value, value == null ? 'Unknown' : String(value).replaceAll('_', ' '), { type: 'listing_fact', field: rule.key }, label);
    }

    for (const category of context.amenityCategories ?? []) {
      if (category.contributes_to_overall === false || category.source === 'lifestyle' || category.source === 'personalization' || category.role === 'bonus' || category.role === 'context') continue;
      // A destination-based commute already captures transit travel time. Do
      // not add a second nearby-station score for the same priority.
      if (hasCommuteDimension && duplicatesCommute(category)) continue;
      const categoryKey = category.key ?? category.type;
      const list = context.amenitiesByPropertyId?.[property.id]?.[categoryKey];
      dims[`amenity_${categoryKey}`] = descriptor(scoreAmenity(property, list), clamp(number(category.weight) ?? 3, 1, 5), list?.length ?? null, list === undefined ? 'Not verified' : `${list.length} nearby`, { type: 'nearby_places', category: categoryKey }, category.label);
    }
  }

  const allKeys = [...new Set(Object.values(candidates).flatMap((dims) => Object.keys(dims)))];
  const includedKeys = new Set(allKeys.filter((key) => properties.every((property) => number(candidates[property.id]?.[key]?.score) != null)));
  if (!includeCommute) includedKeys.delete('commute');
  const totalWeight = [...includedKeys].reduce((sum, key) => sum + (number(candidates[properties[0]?.id]?.[key]?.weight) ?? 0), 0);
  const result = {};

  for (const property of properties) {
    const dims = {};
    for (const key of allKeys) {
      const candidate = candidates[property.id]?.[key] ?? descriptor(null, candidates[properties[0]?.id]?.[key]?.weight ?? 0, null, 'Unknown', { type: 'unavailable' });
      const included = includedKeys.has(key);
      const impact = included && totalWeight ? ((number(candidate.score) - 50) * number(candidate.weight)) / totalWeight : 0;
      dims[key] = { ...candidate, included, exclusion_reason: included ? null : 'At least one option is missing reliable data', impact: Math.round(impact * 100) / 100 };
    }
    const base = 50 + Object.values(dims).reduce((sum, dim) => (
      sum + (dim.included && totalWeight ? ((number(dim.score) - 50) * number(dim.weight)) / totalWeight : 0)
    ), 0);
    const modifiers = requirementModifiers(property, profile, context);
    const appliedPenalty = modifiers.reduce((sum, item) => sum + (number(item.applied_amount) ?? 0), 0);
    const nominalPenalty = modifiers.reduce((sum, item) => sum + (number(item.nominal_amount) ?? 0), 0);
    const conflicts = modifiers.filter((item) => item.status === 'conflicts');
    const unknowns = modifiers.filter((item) => item.status === 'unknown');
    const included = Object.entries(dims).filter(([, dim]) => dim.included);
    const strongest = [...included].sort((a, b) => b[1].impact - a[1].impact)[0];
    const weakest = [...included].sort((a, b) => a[1].impact - b[1].impact)[0];
    result[property.id] = {
      dims,
      dimension_scores: dims,
      base_score: base,
      overall_score: clamp(base + appliedPenalty),
      score_modifiers: modifiers,
      nominal_penalty: nominalPenalty,
      applied_penalty: appliedPenalty,
      requirement_status: conflicts.length ? 'conflicts' : unknowns.length ? 'conditional' : 'clear',
      scoring_version: SCORING_VERSION,
      confidence: confidence(property, context.costLineItemsByPropertyId?.[property.id] ?? []),
      strongest_advantage: strongest ? labelForDimension(strongest[0], dims) : null,
      largest_tradeoff: conflicts[0]?.label ?? (weakest?.[1].impact < 0 ? labelForDimension(weakest[0], dims) : null),
      largest_unknown: unknowns[0]?.label ?? Object.values(dims).find((dim) => !dim.included)?.label ?? null,
    };
  }
  return result;
}
