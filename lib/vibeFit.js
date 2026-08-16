import { buildAmenityCategories } from '@/lib/amenityCategories';
import { haversineMeters } from '@/lib/geo';
import { lifestyleSummaryItems } from '@/lib/lifestyleProfile';

const EMOJI_BY_KEY = {
  daily_grocery: '🛒',
  daily_restaurants: '🍽️',
  home_activity: '🌙',
  interest_live_music: '🎵',
  interest_movies: '🎬',
  interest_museums_arts: '🖼️',
  interest_fitness: '🏋️',
  interest_parks: '🌲',
  interest_nightlife: '🌙',
  interest_cafes: '☕',
  interest_restaurants_takeout: '🍜',
  interest_shops: '🛍️',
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
    ?? (category.type === 'restaurant' ? '🍽️' : category.type === 'park' ? '🌲' : '📍');
}

function countWithin(ranked, minutes) {
  return ranked.filter((item) => item.walkMinutes <= minutes).length;
}

function scoreHomeActivity(preference, within10) {
  if (preference === 'peace_quiet') {
    if (within10 === 0) return 100;
    if (within10 <= 2) return 80;
    if (within10 <= 5) return 55;
    return 25;
  }
  if (preference === 'little_life') {
    if (within10 === 0) return 35;
    if (within10 <= 2) return 80;
    if (within10 <= 5) return 100;
    return 65;
  }
  if (preference === 'middle_of_things') {
    if (within10 === 0) return 20;
    if (within10 <= 2) return 55;
    if (within10 <= 5) return 80;
    return 100;
  }
  return 60;
}

function scoreFor(property, amenities, category) {
  if (amenities === undefined) {
    return { score: null, nearestWalkMinutes: null, nearest: null, within5: 0, within10: 0, within15: 0 };
  }

  const ranked = amenities
    .map((place) => {
      const distance = haversineMeters(property.lat, property.lng, place.lat, place.lng);
      return {
        place,
        distance,
        walkMinutes: distance == null ? null : Math.max(1, Math.round(distance / 80)),
      };
    })
    .filter((item) => item.distance != null)
    .sort((left, right) => left.distance - right.distance);
  const within5 = countWithin(ranked, 5);
  const within10 = countWithin(ranked, 10);
  const within15 = countWithin(ranked, 15);
  const nearest = ranked[0] ?? null;

  if (category.scoring_model === 'home_activity') {
    return {
      score: scoreHomeActivity(category.preference, within10),
      nearestWalkMinutes: nearest?.walkMinutes ?? null,
      nearest: nearest?.place ?? null,
      within5,
      within10,
      within15,
    };
  }
  if (!amenities.length) {
    return { score: 20, nearestWalkMinutes: null, nearest: null, within5, within10, within15 };
  }
  if (!ranked.length) {
    return { score: 40, nearestWalkMinutes: null, nearest: amenities[0] ?? null, within5, within10, within15 };
  }

  let score;
  if (category.scoring_model === 'grocery_weekly_run') {
    score = within15 >= 3 ? 90 : within15 >= 1 ? 70 : 45;
  } else if (category.scoring_model === 'grocery_specialty_markets') {
    score = nearest.walkMinutes <= 10 ? 100 : nearest.walkMinutes <= 15 ? 75 : 45;
  } else {
    score = nearest.walkMinutes <= 5 ? 100 : nearest.walkMinutes <= 10 ? 80 : nearest.walkMinutes <= 15 ? 60 : 35;
  }

  return {
    score,
    nearestWalkMinutes: nearest.walkMinutes,
    nearest: nearest.place,
    within5,
    within10,
    within15,
  };
}

function toneForScore(score) {
  if (score == null) return 'unknown';
  if (score >= 80) return 'strong';
  if (score >= 60) return 'possible';
  return 'tradeoff';
}

function primaryEvidence(evidence) {
  return evidence.filter((item) => item.role !== 'bonus');
}

function verdictFor(evidence) {
  const scores = primaryEvidence(evidence).map((item) => item.score).filter((score) => score != null);
  if (!scores.length) return 'Not enough info';
  const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  if (average >= 80) return 'Strong';
  if (average >= 60) return 'Good';
  return 'Mixed';
}

function confidenceFor(evidence) {
  const primary = primaryEvidence(evidence);
  const verified = primary.filter((item) => item.score != null).length;
  if (!verified) return 'low';
  if (verified >= Math.max(2, primary.length - 1)) return 'high';
  return 'medium';
}

export function vibeEvidenceDetail(item) {
  if (item.category_key === 'home_activity') {
    const count = item.within_10_minutes ?? 0;
    if (item.preference === 'peace_quiet') {
      return count === 0 ? 'No nightlife spots showed up within a 10-minute walk' : `${count} nightlife spot${count === 1 ? '' : 's'} within 10 min`;
    }
    return count === 0 ? 'Little nighttime activity showed up nearby' : `${count} nightlife spot${count === 1 ? '' : 's'} within 10 min`;
  }
  if (item.category_key === 'daily_grocery' && item.nearest_name && item.nearest_walk_minutes != null) {
    if (item.preference === 'weekly_run') {
      return `${item.count} supermarket option${item.count === 1 ? '' : 's'} within roughly a mile`;
    }
    if (item.preference === 'specialty_markets') {
      return `${item.nearest_name} · ~${item.nearest_walk_minutes} min walk`;
    }
    return `${item.nearest_name} · ~${item.nearest_walk_minutes} min walk`;
  }
  if (item.within_10_minutes > 0) {
    return `${item.within_10_minutes} within a 10-min walk`;
  }
  if (item.nearest_name && item.nearest_walk_minutes != null) {
    return `${item.nearest_name} · ~${item.nearest_walk_minutes} min walk`;
  }
  return item.score == null ? 'Not verified yet' : `No nearby options found in the search area`;
}

function fallbackSummary(propertyLabel, evidence) {
  const primary = primaryEvidence(evidence).filter((item) => item.score != null);
  if (!primary.length) return `There isn’t enough verified nearby-place data to describe ${propertyLabel}’s day-to-day fit yet.`;
  const ranked = [...primary].sort((left, right) => right.score - left.score);
  const best = ranked[0];
  const tradeoff = ranked.find((item) => item.score < 60);
  const bestText = `${best.label.toLowerCase()} — ${vibeEvidenceDetail(best).toLowerCase()}`;
  return tradeoff
    ? `${propertyLabel}’s easiest match is ${bestText}. The trade-off is ${tradeoff.label.toLowerCase()}.`
    : `${propertyLabel}’s easiest match is ${bestText}.`;
}

export function createVibeFit({ property, propertyLabel, profile = {}, amenitiesByCategory = {} }) {
  const categories = buildAmenityCategories(profile);
  const evidence = categories.map((category) => {
    const amenities = amenitiesByCategory[category.key];
    const result = scoreFor(property, amenities, category);
    const nearestName = result.nearest?.placeName ?? result.nearest?.place_name ?? null;
    return {
      id: `${property.id}:${category.key}`,
      category_key: category.key,
      label: category.label,
      emoji: emojiFor(category),
      count: amenities?.length ?? 0,
      score: result.score,
      role: category.role ?? 'primary',
      importance: category.weight,
      preference: category.preference,
      nearest_name: nearestName,
      nearest_walk_minutes: result.nearestWalkMinutes,
      within_5_minutes: result.within5,
      within_10_minutes: result.within10,
      within_15_minutes: result.within15,
    };
  });
  const tags = evidence.map((item) => ({
    emoji: item.emoji,
    label: `${item.label} · ${vibeEvidenceDetail(item)}`,
    tone: toneForScore(item.score),
    role: item.role,
    evidence_ids: [item.id],
  }));
  const lifestyle = lifestyleSummaryItems(profile);
  const dayToDayNote = String(profile?.free_text_notes ?? '').split('\n')
    .find((line) => line.startsWith('Day-to-day note: '))
    ?.slice('Day-to-day note: '.length).trim() ?? '';
  const label = propertyLabel ?? property.label ?? 'This property';
  return {
    version: 2,
    verdict: verdictFor(evidence),
    summary: fallbackSummary(label, evidence),
    tags,
    confidence: confidenceFor(evidence),
    evidence,
    lifestyle: { ...lifestyle, note: dayToDayNote || null },
    source: 'deterministic',
  };
}

export function vibeMatchItems(vibe = {}, limit = 3, meaningfulKeys = null) {
  return (vibe.evidence ?? [])
    .filter((item) => item.role !== 'bonus' && item.score >= 60)
    .filter((item) => !meaningfulKeys || meaningfulKeys.has(item.category_key) || item.importance >= 4)
    .sort((left, right) => (right.importance ?? 0) - (left.importance ?? 0) || right.score - left.score)
    .slice(0, limit)
    .map((item) => ({
      id: item.id,
      categoryKey: item.category_key,
      label: item.label,
      detail: vibeEvidenceDetail(item),
      score: item.score,
      within10: item.within_10_minutes,
    }));
}

export function vibeBonusItems(vibe = {}, limit = 1, meaningfulKeys = null) {
  return (vibe.evidence ?? [])
    .filter((item) => item.role === 'bonus' && item.score >= 60)
    .filter((item) => !meaningfulKeys || meaningfulKeys.has(item.category_key))
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
    .map((item) => ({
      id: item.id,
      categoryKey: item.category_key,
      label: item.label,
      detail: vibeEvidenceDetail(item),
      score: item.score,
      within10: item.within_10_minutes,
    }));
}

export function vibeTradeoffItems(vibe = {}, limit = 1, meaningfulKeys = null) {
  return (vibe.evidence ?? [])
    .filter((item) => item.role !== 'bonus' && item.score != null && item.score < 60)
    .filter((item) => !meaningfulKeys || meaningfulKeys.has(item.category_key) || item.importance >= 4)
    .sort((left, right) => left.score - right.score)
    .slice(0, limit)
    .map((item) => ({
      id: item.id,
      categoryKey: item.category_key,
      label: item.label,
      detail: vibeEvidenceDetail(item),
      score: item.score,
      within10: item.within_10_minutes,
    }));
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
