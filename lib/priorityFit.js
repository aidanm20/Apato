import { haversineMeters } from '@/lib/geo';

const CORE_DIMENSION_KEYWORDS = {
  monthly_affordability: ['rent', 'cost', 'afford', 'budget', 'price', 'monthly'],
  movein_affordability: ['move-in', 'movein', 'move in', 'upfront', 'deposit', 'cash'],
  commute: ['commute', 'transit', 'travel', 'drive'],
  space: ['space', 'size', 'sqft', 'square', 'room'],
};

const CORE_BASE_WEIGHT = {
  monthly_affordability: 3,
  movein_affordability: 2,
  commute: 3,
  space: 2,
};

export const DIMENSION_LABEL = {
  monthly_affordability: 'Monthly affordability',
  movein_affordability: 'Move-in affordability',
  commute: 'Commute',
  space: 'Space',
  pet_fit: 'Pet fit',
  parking_fit: 'Parking fit',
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

function scoreMonthlyAffordability(costSummary, budget) {
  if (!budget) return 60;
  if (costSummary.monthlyMax <= budget) return 100;
  return clamp(100 - ((costSummary.monthlyMax - budget) / budget) * 200);
}

function scoreMoveInAffordability(costSummary, budget) {
  if (!budget) return 60;
  if (costSummary.moveInMax <= budget) return 100;
  return clamp(100 - ((costSummary.moveInMax - budget) / budget) * 150);
}

function scoreCommute(commute) {
  if (!commute) return null;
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

    dims.monthly_affordability = {
      score: scoreMonthlyAffordability(costSummary, profile?.monthly_budget),
      weight: weightFor(priorities, CORE_DIMENSION_KEYWORDS.monthly_affordability, CORE_BASE_WEIGHT.monthly_affordability),
    };
    dims.movein_affordability = {
      score: scoreMoveInAffordability(costSummary, profile?.movein_budget),
      weight: weightFor(priorities, CORE_DIMENSION_KEYWORDS.movein_affordability, CORE_BASE_WEIGHT.movein_affordability),
    };
    const commuteScore = scoreCommute(commute);
    if (commuteScore != null) {
      dims.commute = { score: commuteScore, weight: weightFor(priorities, CORE_DIMENSION_KEYWORDS.commute, CORE_BASE_WEIGHT.commute) };
    }
    dims.space = {
      score: scoreSpace(property, properties),
      weight: weightFor(priorities, CORE_DIMENSION_KEYWORDS.space, CORE_BASE_WEIGHT.space),
    };
    const petScore = scorePetFit(property, profile ?? {});
    if (petScore != null) dims.pet_fit = { score: petScore, weight: 3 };
    const parkingScore = scoreParkingFit(property, profile ?? {});
    if (parkingScore != null) dims.parking_fit = { score: parkingScore, weight: 3 };

    for (const category of context.amenityCategories ?? []) {
      const list = context.amenitiesByPropertyId[property.id]?.[category.type];
      const amenityScore = scoreAmenityCategory(list, property);
      if (amenityScore != null) {
        dims[`amenity_${category.type}`] = { score: amenityScore, weight: category.weight, label: category.label };
      }
    }

    const totalWeight = Object.values(dims).reduce((s, d) => s + d.weight, 0);
    const overall = totalWeight
      ? Object.values(dims).reduce((s, d) => s + d.score * d.weight, 0) / totalWeight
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
    for (const [key, { score, label }] of Object.entries(mine)) {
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
        : `${best.label} (relative strength)`
      : null;
    scoresByProperty[property.id].largest_tradeoff = worst && (single ? worst.score < 60 : worst.margin < 0)
      ? single
        ? `${worst.label} (worth weighing)`
        : `${worst.label} (relative weakness)`
      : null;

    const costItems = context.costLineItemsByPropertyId[property.id] ?? [];
    const unresolvedCost = costItems.find((i) => i.source === 'needs_confirmation');
    scoresByProperty[property.id].largest_unknown =
      unresolvedCost?.label ?? property.missing_fields?.[0] ?? null;
  }

  return scoresByProperty;
}
