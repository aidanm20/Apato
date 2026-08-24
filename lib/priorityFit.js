import { haversineMeters } from '@/lib/geo';
import { homePreferenceStrength } from '@/lib/homePreferences';

const CORE_DIMENSION_KEYWORDS = {
  monthly_affordability: ['rent', 'cost', 'afford', 'budget', 'price', 'monthly'],
  movein_affordability: ['move-in', 'movein', 'move in', 'upfront', 'deposit', 'cash'],
  commute: ['commute', 'transit', 'travel', 'drive'],
  space: ['space', 'size', 'sqft', 'square', 'room'],
};

const CORE_BASE_WEIGHT = {
  monthly_affordability: 3,
  movein_affordability: 3,
  commute: 3,
  space: 3,
};

// Structural floor for the four decision-driving dimensions (monthly cost,
// move-in cost, commute, space): at equal stated importance they always
// outweigh a discretionary interest (pet/parking/laundry fit, an amenity
// category like a gym or live-music venue — those run weight ~2-4). A user
// can still flip that by rating a discretionary interest as high as possible
// while rating a core dimension low — this only sets the default balance.
const CORE_WEIGHT_MULTIPLIER = 1.6;

export const DIMENSION_LABEL = {
  monthly_affordability: 'Monthly affordability',
  movein_affordability: 'Move-in affordability',
  commute: 'Commute',
  space: 'Space',
  pet_fit: 'Pet fit',
  parking_fit: 'Parking fit',
  laundry_fit: 'Laundry',
  ac_fit: 'AC',
};

// Shared by PriorityFit's cross-property chart and PropertyCard's per-property
// breakdown so both read dimension labels the same way.
export function labelForDimension(key, dims) {
  return dims[key]?.label ?? DIMENSION_LABEL[key] ?? key.replace(/^amenity_/, '').replace(/_/g, ' ');
}

function clamp(n, min = 0, max = 100) {
  return Math.max(min, Math.min(max, n));
}

function weightFor(priorities, keywords, fallback) {
  for (const p of priorities || []) {
    const text = (p.dimension || '').toLowerCase();
    if (keywords.some((kw) => text.includes(kw))) return p.weight ?? fallback;
  }
  return fallback;
}

function boundedPairwiseWeight(profile, field, baseWeight) {
  let adjustment = 0;
  for (const preference of profile?.pairwise_preferences ?? []) {
    if (preference.left !== field && preference.right !== field) continue;
    if (preference.preferred === field) adjustment += 0.5;
    else if (preference.preferred !== 'balanced') adjustment -= 0.5;
  }
  return Math.max(1, Math.min(5, baseWeight + Math.max(-0.5, Math.min(0.5, adjustment))));
}

function factValue(property, field) {
  const fact = property.fact_states?.[field];
  if (!fact || !['confirmed_present', 'confirmed_absent', 'estimated'].includes(fact.status)) return null;
  return fact.value;
}

function profileUsesField(profile, field) {
  return (profile?.structured_requirements ?? []).some((requirement) => requirement.field === field)
    || (profile?.pairwise_preferences ?? []).some((preference) => preference.left === field || preference.right === field)
    || (profile?.priorities ?? []).some((priority) => (priority.dimension ?? '').toLowerCase().includes(field))
    || (field === 'laundry' && homePreferenceStrength(profile, [/laundry/i]) != null)
    || (field === 'air_conditioning' && homePreferenceStrength(profile, [/air conditioning|\bac\b/i]) != null);
}

function scoreLaundry(property) {
  const value = factValue(property, 'laundry');
  if (value == null) return null;
  return { in_unit: 100, shared: 60, none: 20 }[value] ?? 50;
}

function scoreAC(property) {
  const value = factValue(property, 'air_conditioning');
  if (value == null) return null;
  return value === true ? 100 : 20;
}

function preferenceNumber(profile, id) {
  const value = Number(profile?.structured_requirements?.find((item) => item.id === id)?.desired_value);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function monthlyAffordabilityScore(costSummary, profile) {
  const maximum = Number(profile?.monthly_budget);
  if (!Number.isFinite(maximum) || maximum <= 0) return null;
  const cost = Number(costSummary?.monthlyMax);
  if (!Number.isFinite(cost)) return null;
  const comfortable = Math.min(preferenceNumber(profile, 'comfortable_monthly_budget') ?? maximum, maximum);
  if (cost <= comfortable) return 100;
  if (cost <= maximum) {
    const span = Math.max(1, maximum - comfortable);
    return clamp(100 - ((cost - comfortable) / span) * 30);
  }
  const overageWindow = Math.max(1, maximum * 0.15);
  return clamp(70 - ((cost - maximum) / overageWindow) * 70);
}

function scoreMoveInAffordability(costSummary, budget) {
  if (!budget) return 60;
  if (costSummary.moveInMax <= budget) return 100;
  return clamp(100 - ((costSummary.moveInMax - budget) / budget) * 150);
}

export function commuteFitScore(commute, profile) {
  if (!commute) return null;
  const target = preferenceNumber(profile, 'commute_target');
  if (target != null) return clamp(100 - Math.max(0, commute.durationMinutes - target) * 2);
  return clamp(100 - commute.durationMinutes * 2);
}

function scoreSpace(property, allProperties) {
  const sizes = allProperties.map((p) => p.sqft).filter((v) => v != null);
  if (property.sqft == null || sizes.length < 2) return 50;
  const min = Math.min(...sizes);
  const max = Math.max(...sizes);
  if (min === max) return 50;
  return clamp(((property.sqft - min) / (max - min)) * 100);
}

function scorePetFit(property, profile) {
  if (!profile.has_pet) return null;
  const policy = (property.pet_policy || '').toLowerCase();
  if (!property.pet_policy) return 50;
  if (policy.includes('no pets') || policy.includes('not allowed')) return 0;
  return 100;
}

function scoreParkingFit(property, profile) {
  if (!profile.needs_parking) return null;
  const info = (property.parking_info || '').toLowerCase();
  if (!property.parking_info) return 50;
  if (info.includes('no parking') || info.includes('not available')) return 20;
  if (info.includes('included') || info.includes('free')) return 100;
  return 70;
}

function scoreAmenityCategory(propertyAmenities, property) {
  // undefined = lookup failed or was never attempted — exclude from scoring
  // rather than treating it as "checked, found nothing nearby".
  if (propertyAmenities === undefined) return null;
  const list = propertyAmenities;
  if (list.length === 0) return 20;
  const distances = list
    .map((a) => haversineMeters(property.lat, property.lng, a.lat, a.lng))
    .filter((d) => d != null);
  if (distances.length === 0) return 40;
  const nearest = Math.min(...distances);
  if (nearest <= 400) return 100;
  if (nearest <= 800) return 80;
  if (nearest <= 1600) return 60;
  return 35;
}

function computeConfidence(property, costLineItems) {
  const unresolved = costLineItems.filter((i) => i.source === 'needs_confirmation').length;
  const missing = property.missing_fields?.length ?? 0;
  if (unresolved <= 1 && missing <= 2) return 'high';
  if (unresolved >= 4 || missing >= 6) return 'low';
  return 'medium';
}

// properties: array of comparison_properties rows
// profile: user_profiles row
// context: { costsByPropertyId, commuteByPropertyId, amenitiesByPropertyId (map propertyId -> {categoryType: [amenities]}), amenityCategories }
export function computePriorityFit(properties, profile, context) {
  const priorities = profile?.priorities ?? [];
  const scoresByProperty = {};

  for (const property of properties) {
    const costSummary = context.costSummaryByPropertyId[property.id];
    const commute = context.commuteByPropertyId[property.id];
    const dims = {};

    const monthlyScore = monthlyAffordabilityScore(costSummary, profile);
    if (monthlyScore != null) dims.monthly_affordability = {
      score: monthlyScore,
      weight: CORE_WEIGHT_MULTIPLIER * boundedPairwiseWeight(profile, 'monthly_rent', weightFor(priorities, CORE_DIMENSION_KEYWORDS.monthly_affordability, CORE_BASE_WEIGHT.monthly_affordability)),
    };
    if (profile?.movein_budget) dims.movein_affordability = {
      score: scoreMoveInAffordability(costSummary, profile.movein_budget),
      weight: CORE_WEIGHT_MULTIPLIER * weightFor(priorities, CORE_DIMENSION_KEYWORDS.movein_affordability, CORE_BASE_WEIGHT.movein_affordability),
    };
    const commuteScore = commuteFitScore(commute, profile);
    if (commuteScore != null) {
      dims.commute = { score: commuteScore, weight: CORE_WEIGHT_MULTIPLIER * boundedPairwiseWeight(profile, 'commute', weightFor(priorities, CORE_DIMENSION_KEYWORDS.commute, CORE_BASE_WEIGHT.commute)) };
    }
    dims.space = {
      score: scoreSpace(property, properties),
      weight: CORE_WEIGHT_MULTIPLIER * weightFor(priorities, CORE_DIMENSION_KEYWORDS.space, CORE_BASE_WEIGHT.space),
    };
    const petScore = scorePetFit(property, profile ?? {});
    if (petScore != null) dims.pet_fit = { score: petScore, weight: 3 };
    const parkingScore = scoreParkingFit(property, profile ?? {});
    if (parkingScore != null) dims.parking_fit = { score: parkingScore, weight: 3 };

    if (profileUsesField(profile, 'laundry')) {
      const laundryScore = scoreLaundry(property);
      if (laundryScore != null) dims.laundry_fit = {
        score: laundryScore,
        weight: boundedPairwiseWeight(profile, 'laundry', homePreferenceStrength(profile, [/laundry/i]) ?? weightFor(priorities, ['laundry'], 2)),
      };
    }
    if (profileUsesField(profile, 'air_conditioning')) {
      const acScore = scoreAC(property);
      if (acScore != null) dims.ac_fit = {
        score: acScore,
        weight: boundedPairwiseWeight(profile, 'air_conditioning', homePreferenceStrength(profile, [/air conditioning|\bac\b/i]) ?? weightFor(priorities, ['air conditioning', 'ac'], 2)),
      };
    }

    for (const category of context.amenityCategories ?? []) {
      const key = category.key ?? category.type;
      const list = context.amenitiesByPropertyId[property.id]?.[key];
      const amenityScore = scoreAmenityCategory(list, property);
      if (amenityScore != null) {
        dims[`amenity_${key}`] = {
          score: amenityScore,
          weight: category.weight,
          label: category.label,
          contributes_to_overall: category.contributes_to_overall !== false,
        };
      }
    }

    const scoringDimensions = Object.values(dims).filter((dimension) => dimension.contributes_to_overall !== false);
    const totalWeight = scoringDimensions.reduce((s, d) => s + d.weight, 0);
    const overall = totalWeight
      ? scoringDimensions.reduce((s, d) => s + d.score * d.weight, 0) / totalWeight
      : 50;

    scoresByProperty[property.id] = {
      dims,
      overall_score: Math.round(overall),
      confidence: computeConfidence(property, context.costLineItemsByPropertyId[property.id] ?? []),
    };
  }

  // Advantage/tradeoff: compare each property's dimension score against the average of the others.
  // With a single listing there's nothing to compare against, so fall back to
  // the highest/lowest absolute-scoring dimension instead of leaving both null.
  const single = properties.length === 1;
  for (const property of properties) {
    const mine = scoresByProperty[property.id].dims;
    let best = null;
    let worst = null;
    for (const [key, { score, label, contributes_to_overall: contributesToOverall }] of Object.entries(mine)) {
      if (contributesToOverall === false) continue;
      const niceLabel = label ?? DIMENSION_LABEL[key] ?? key;
      if (single) {
        if (!best || score > best.score) best = { label: niceLabel, score };
        if (!worst || score < worst.score) worst = { label: niceLabel, score };
        continue;
      }
      const others = properties
        .filter((p) => p.id !== property.id)
        .map((p) => scoresByProperty[p.id].dims[key]?.score)
        .filter((v) => v != null);
      if (others.length === 0) continue;
      const avgOthers = others.reduce((a, b) => a + b, 0) / others.length;
      const margin = score - avgOthers;
      if (!best || margin > best.margin) best = { label: niceLabel, margin, score };
      if (!worst || margin < worst.margin) worst = { label: niceLabel, margin, score };
    }
    scoresByProperty[property.id].strongest_advantage = best
      ? single
        ? `${best.label} (strong point)`
        : best.label
      : null;
    scoresByProperty[property.id].largest_tradeoff = worst && (single ? worst.score < 60 : worst.margin < 0)
      ? single
        ? `${worst.label} (worth weighing)`
        : worst.label
      : null;

    const costItems = context.costLineItemsByPropertyId[property.id] ?? [];
    const unresolvedCost = costItems.find((i) => i.source === 'needs_confirmation');
    scoresByProperty[property.id].largest_unknown =
      unresolvedCost?.label ?? property.missing_fields?.[0] ?? null;
  }

  return scoresByProperty;
}
