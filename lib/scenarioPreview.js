import { supabase } from '@/lib/supabase';
import { getCommute } from '@/lib/mapbox';
import { computeAllCostLineItems, summarizeCosts } from '@/lib/costEngine';
import { computePriorityFit } from '@/lib/priorityFit';
import { matchAmenityCategories } from '@/lib/amenityCategories';
import { createVibeFit } from '@/lib/vibeFit';
import { buildResultsInsights } from '@/lib/resultsInsights';

// Recomputes costs + Priority Fit against hypothetical profile overrides
// WITHOUT touching stored data — the base comparison is untouched, this is a
// pure "what if" projection (Section VII). Reuses the exact same deterministic
// cost/scoring functions as the real generation pipeline so numbers are
// consistent, just layered on top of overrides instead of the saved profile.
//
// Scope note: commute is re-fetched live only when travel mode changes (cheap,
// uses existing lat/lng — no geocoding). Amenity categories not already fetched
// for this comparison won't score in a preview; a new lifestyle priority still
// needs a full "Regenerate Comparison" to fetch fresh Places data.
export async function previewScenario(comparisonId, overrides) {
  const { data: properties } = await supabase
    .from('comparison_properties')
    .select('*')
    .eq('comparison_id', comparisonId)
    .order('position');

  const { data: baseProfile } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('comparison_id', comparisonId)
    .maybeSingle();

  const profile = { ...baseProfile, ...overrides };

  const propertyIds = (properties ?? []).map((p) => p.id);
  const [commuteRes, amenitiesRes] = await Promise.all([
    supabase.from('commute_results').select('*').in('property_id', propertyIds),
    supabase.from('nearby_amenities').select('*').in('property_id', propertyIds),
  ]);

  const commuteByPropertyId = Object.fromEntries(
    (commuteRes.data ?? []).map((c) => [c.property_id, {
      durationMinutes: c.duration_minutes,
      distanceMeters: c.distance,
      mode: c.mode,
    }])
  );

  const modeChanged = overrides.commute_mode && overrides.commute_mode !== baseProfile?.commute_mode;
  if (modeChanged && profile.commute_lat != null) {
    for (const property of properties ?? []) {
      if (property.lat == null) continue;
      const commute = await getCommute({
        originLat: property.lat,
        originLng: property.lng,
        destLat: profile.commute_lat,
        destLng: profile.commute_lng,
        mode: profile.commute_mode,
      });
      if (commute) commuteByPropertyId[property.id] = commute;
    }
  }

  const amenitiesByPropertyId = {};
  for (const property of properties ?? []) {
    amenitiesByPropertyId[property.id] = {};
    for (const row of (amenitiesRes.data ?? []).filter((r) => r.property_id === property.id)) {
      (amenitiesByPropertyId[property.id][row.category] ??= []).push(row);
    }
  }
  const amenityCategories = matchAmenityCategories(profile?.priorities);

  const costLineItemsByPropertyId = {};
  const costSummaryByPropertyId = {};
  for (const property of properties ?? []) {
    const items = computeAllCostLineItems(property, profile);
    costLineItemsByPropertyId[property.id] = items;
    costSummaryByPropertyId[property.id] = summarizeCosts(items, profile);
  }

  const vibeFitsByPropertyId = Object.fromEntries((properties ?? []).map((property, index) => [
    property.id,
    createVibeFit({
      property,
      propertyLabel: property.label ?? String.fromCharCode(65 + index),
      profile,
      amenitiesByCategory: amenitiesByPropertyId[property.id] ?? {},
    }),
  ]));

  const scores = computePriorityFit(properties ?? [], profile, {
    costLineItemsByPropertyId,
    costSummaryByPropertyId,
    commuteByPropertyId,
    amenitiesByPropertyId,
    amenityCategories,
    vibeFitsByPropertyId,
  });

  const normalizedScores = Object.fromEntries(Object.entries(scores).map(([id, score]) => [id, {
    ...score,
    dimension_scores: score.dimension_scores ?? score.dims,
    vibe_fit: vibeFitsByPropertyId[id],
  }]));
  const insights = buildResultsInsights({ properties: properties ?? [], profile, scoresByPropertyId: normalizedScores, costLineItemsByPropertyId });
  return { costLineItemsByPropertyId, costSummaryByPropertyId, commuteByPropertyId, scores, insights };
}
