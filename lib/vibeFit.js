import { buildAmenityCategories } from '@/lib/amenityCategories';
import { haversineMeters } from '@/lib/geo';
import { lifestyleSummaryItems } from '@/lib/lifestyleProfile';

const EMOJI_BY_KEY = {
  daily_grocery: '🛒',
  daily_restaurants: '🍽️',
  interest_live_music: '🎵',
  interest_movies: '🎬',
  interest_museums_arts: '🎨',
  interest_fitness: '🏋️',
  interest_parks: '🌳',
  interest_nightlife: '🌙',
  interest_cafes: '☕',
  cuisine_chinese: '🥟',
  cuisine_japanese: '🍣',
  cuisine_korean: '🍲',
  cuisine_italian: '🍝',
  cuisine_mexican: '🌮',
  cuisine_indian: '🍛',
  cuisine_mediterranean: '🫒',
  cuisine_vegetarian: '🥗',
};

function emojiFor(category) {
  return EMOJI_BY_KEY[category.key]
    ?? (category.type === 'restaurant' ? '🍽️' : category.type === 'park' ? '🌳' : '📍');
}

function scoreFor(property, amenities) {
  if (amenities === undefined) return { score: null, nearestWalkMinutes: null, nearest: null };
  if (amenities.length === 0) return { score: 20, nearestWalkMinutes: null, nearest: null };
  const ranked = amenities
    .map((place) => ({
      place,
      distance: haversineMeters(property.lat, property.lng, place.lat, place.lng),
    }))
    .filter((item) => item.distance != null)
    .sort((left, right) => left.distance - right.distance);
  if (!ranked.length) return { score: 40, nearestWalkMinutes: null, nearest: amenities[0] ?? null };
  const nearest = ranked[0];
  const score = nearest.distance <= 400 ? 100 : nearest.distance <= 800 ? 80 : nearest.distance <= 1600 ? 60 : 35;
  return {
    score,
    nearestWalkMinutes: Math.max(1, Math.round(nearest.distance / 80)),
    nearest: nearest.place,
  };
}

function toneForScore(score) {
  if (score == null) return 'unknown';
  if (score >= 80) return 'strong';
  if (score >= 60) return 'possible';
  return 'tradeoff';
}

function verdictFor(evidence) {
  const scores = evidence.map((item) => item.score).filter((score) => score != null);
  if (!scores.length) return 'Not enough info';
  const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  if (average >= 80) return 'Feels like your scene';
  if (average >= 60) return 'Good everyday fit';
  return 'Some compromises';
}

function confidenceFor(evidence) {
  const verified = evidence.filter((item) => item.score != null).length;
  if (!verified) return 'low';
  if (verified >= Math.max(2, evidence.length - 1)) return 'high';
  return 'medium';
}

function fallbackSummary(propertyLabel, evidence) {
  const ranked = evidence.filter((item) => item.score != null).sort((left, right) => right.score - left.score);
  if (!ranked.length) return `There isn’t enough verified nearby-place data to describe ${propertyLabel}’s vibe yet.`;
  const best = ranked[0];
  const bestDetail = best.nearest_name && best.nearest_walk_minutes != null
    ? `${best.nearest_name} is about a ${best.nearest_walk_minutes}-minute walk away`
    : `${best.count} nearby option${best.count === 1 ? '' : 's'} showed up for ${best.label.toLowerCase()}`;
  const tradeoff = ranked.find((item) => item.score < 60);
  return tradeoff
    ? `${propertyLabel} looks strongest for ${best.label.toLowerCase()}—${bestDetail}. ${tradeoff.label} is the lifestyle trade-off here.`
    : `${propertyLabel} looks strongest for ${best.label.toLowerCase()}—${bestDetail}.`;
}

export function createVibeFit({ property, propertyLabel, profile = {}, amenitiesByCategory = {} }) {
  const categories = buildAmenityCategories(profile);
  const evidence = categories.map((category) => {
    const amenities = amenitiesByCategory[category.key];
    const result = scoreFor(property, amenities);
    const nearestName = result.nearest?.placeName ?? result.nearest?.place_name ?? null;
    const id = `${property.id}:${category.key}`;
    return {
      id,
      category_key: category.key,
      label: category.label,
      emoji: emojiFor(category),
      count: amenities?.length ?? 0,
      score: result.score,
      nearest_name: nearestName,
      nearest_walk_minutes: result.nearestWalkMinutes,
    };
  });
  const tags = evidence.map((item) => {
    let label = item.label;
    if (item.nearest_name && item.nearest_walk_minutes != null && item.category_key === 'daily_grocery') {
      label = `${item.nearest_name} · ${item.nearest_walk_minutes} min`;
    } else if (item.score == null) {
      label = `${item.label} · not verified`;
    } else if (item.count === 0) {
      label = `Limited ${item.label.toLowerCase()}`;
    } else {
      label = `${item.label} · ${item.count} nearby`;
    }
    return { emoji: item.emoji, label, tone: toneForScore(item.score), evidence_ids: [item.id] };
  });
  const lifestyle = lifestyleSummaryItems(profile);
  const label = propertyLabel ?? property.label ?? 'This property';
  return {
    verdict: verdictFor(evidence),
    summary: fallbackSummary(label, evidence),
    tags,
    confidence: confidenceFor(evidence),
    evidence,
    lifestyle,
    source: 'deterministic',
  };
}

export function vibeFitFromStoredResults({ property, propertyLabel, profile, amenityRows = [], dimensionScores = {} }) {
  const categories = buildAmenityCategories(profile);
  const amenitiesByCategory = {};
  for (const category of categories) {
    const rows = amenityRows
      .filter((row) => row.category === category.key)
      .map((row) => ({ ...row, placeName: row.place_name }));
    const wasChecked = dimensionScores[`amenity_${category.key}`] != null;
    if (rows.length || wasChecked) amenitiesByCategory[category.key] = rows;
  }
  return createVibeFit({ property, propertyLabel, profile, amenitiesByCategory });
}
