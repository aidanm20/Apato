import { supabase } from '@/lib/supabase';
import { geocodeAddress, getCommute, getNearbyMajorRoads } from '@/lib/mapbox';
import { getNearbyAmenities } from '@/lib/places';
import { computeAllCostLineItems, summarizeCosts } from '@/lib/costEngine';
import { computePriorityFit } from '@/lib/priorityFit';
import { buildAmenityCategories } from '@/lib/amenityCategories';
import { generateQuestions } from '@/lib/questionGen';
import { NYC_SEARCH_BBOX, NYC_SEARCH_PROXIMITY } from '@/lib/locationSearchConfig';
import { generateVibeFits } from '@/lib/ai/generateVibeFit';
import { buildResultsInsights } from '@/lib/resultsInsights';
import { generateResultsTake } from '@/lib/ai/generateResultsTake';

async function loadProperties(comparisonId) {
  const { data } = await supabase
    .from('comparison_properties')
    .select('*')
    .eq('comparison_id', comparisonId)
    .order('position');
  return data ?? [];
}

async function ensureGeocoded(properties, profile) {
  for (const property of properties) {
    if (property.lat == null && property.lng == null && property.address) {
      const coords = await geocodeAddress(property.address);
      if (coords) {
        await supabase.from('comparison_properties')
          .update({ lat: coords.lat, lng: coords.lng })
          .eq('id', property.id);
        property.lat = coords.lat;
        property.lng = coords.lng;
      }
    }
  }

  if (profile?.commute_destination_address && profile.commute_lat == null) {
    const coords = await geocodeAddress(profile.commute_destination_address, {
      bbox: NYC_SEARCH_BBOX,
      proximity: NYC_SEARCH_PROXIMITY,
      country: 'US',
      types: ['poi', 'address', 'neighborhood', 'place'],
    });
    if (coords) {
      await supabase.from('user_profiles')
        .update({ commute_lat: coords.lat, commute_lng: coords.lng })
        .eq('id', profile.id);
      profile.commute_lat = coords.lat;
      profile.commute_lng = coords.lng;
    }
  }
}

async function generateCosts(properties, profile) {
  const costLineItemsByPropertyId = {};
  const costSummaryByPropertyId = {};

  for (const property of properties) {
    const items = computeAllCostLineItems(property, profile);
    const { error: deleteError } = await supabase.from('cost_line_items').delete().eq('property_id', property.id);
    if (deleteError) throw new Error(`Could not refresh costs for property ${property.position}: ${deleteError.message}`);
    if (items.length > 0) {
      const { error: insertError } = await supabase
        .from('cost_line_items')
        .insert(items.map((i) => ({ ...i, property_id: property.id })));
      if (insertError) throw new Error(`Could not save costs for property ${property.position}: ${insertError.message}`);
    }
    costLineItemsByPropertyId[property.id] = items;
    costSummaryByPropertyId[property.id] = summarizeCosts(items, profile);
  }

  return { costLineItemsByPropertyId, costSummaryByPropertyId };
}

async function generateCommute(properties, profile) {
  const commuteByPropertyId = {};
  if (!profile?.commute_destination_address) return commuteByPropertyId;
  for (const property of properties) {
    const commuteFact = property.fact_states?.commute;
    if (
      ['confirmed_present', 'estimated'].includes(commuteFact?.status)
      && Number.isFinite(Number(commuteFact.value))
    ) {
      commuteByPropertyId[property.id] = {
        durationMinutes: Number(commuteFact.value),
        distanceMeters: null,
        mode: profile?.commute_mode ?? 'transit',
      };
    }
  }
  if (profile?.commute_lat == null) return commuteByPropertyId;

  for (const property of properties) {
    await supabase.from('commute_results').delete().eq('property_id', property.id);
    if (property.lat == null) continue;

    const commute = await getCommute({
      originLat: property.lat,
      originLng: property.lng,
      destLat: profile.commute_lat,
      destLng: profile.commute_lng,
      mode: profile.commute_mode || 'transit',
    });
    if (!commute) continue;

    await supabase.from('commute_results').insert({
      property_id: property.id,
      destination_label: profile.commute_destination_address,
      // Preserve provider provenance without requiring a schema migration so
      // old, pre-Google-Routes "transit" rows (estimated, not verified) can
      // never be mistaken for a Google-verified transit route. Only applies
      // to transit — walk/bike/drive rows just keep their real mode.
      mode: commute.mode === 'transit' && commute.provider === 'google_routes' ? 'transit_google' : commute.mode,
      distance: commute.distanceMeters,
      duration_minutes: commute.durationMinutes,
    });
    commuteByPropertyId[property.id] = commute;
  }

  return commuteByPropertyId;
}

async function generateAmenities(properties, profile) {
  const amenityCategories = buildAmenityCategories(profile);
  const amenitiesByPropertyId = {};

  for (const property of properties) {
    amenitiesByPropertyId[property.id] = {};
    await supabase.from('nearby_amenities').delete().eq('property_id', property.id);
    if (property.lat == null) continue;

    for (const category of amenityCategories) {
      let results;
      try {
        results = category.provider === 'mapbox_streets'
          ? await getNearbyMajorRoads({ lat: property.lat, lng: property.lng })
          : await getNearbyAmenities({
            lat: property.lat,
            lng: property.lng,
            category: category.type,
            keyword: category.keyword,
          });
      } catch (err) {
        console.error(`Context lookup failed for ${category.key} on property ${property.id}:`, err.message);
        continue;
      }
      amenitiesByPropertyId[property.id][category.key] = results;
      if (results.length > 0) {
        await supabase.from('nearby_amenities').insert(
          results.map((r) => ({
            property_id: property.id,
            category: category.key,
            place_name: r.placeName,
            lat: r.lat,
            lng: r.lng,
            raw: r.raw,
          }))
        );
      }
    }
  }

  return { amenitiesByPropertyId, amenityCategories };
}

async function generateQuestionsForAll(properties, costLineItemsByPropertyId, profile) {
  for (const property of properties) {
    const { data: answeredQuestions } = await supabase.from('questions')
      .select('question_text')
      .eq('property_id', property.id)
      .eq('created_by', 'ai')
      .eq('status', 'answered');
    const answeredText = new Set((answeredQuestions ?? []).map((question) => question.question_text));

    await supabase.from('questions')
      .delete()
      .eq('property_id', property.id)
      .eq('created_by', 'ai')
      .eq('status', 'open');

    let questions = [];
    try {
      questions = await generateQuestions(property, costLineItemsByPropertyId[property.id] ?? [], profile);
    } catch {
      questions = [];
    }
    questions = questions.filter((question) => !answeredText.has(question));
    if (questions.length > 0) {
      await supabase.from('questions').insert(
        questions.map((q) => ({ property_id: property.id, question_text: q, created_by: 'ai', status: 'open' }))
      );
    }
  }
}

async function generatePriorityFit(properties, profile, context) {
  const vibeFits = await generateVibeFits(properties, profile, context.amenitiesByPropertyId);
  const scores = computePriorityFit(properties, profile, { ...context, vibeFitsByPropertyId: vibeFits });

  for (const property of properties) {
    await supabase.from('priority_fit_scores').delete().eq('property_id', property.id);
    const s = scores[property.id];
    const row = {
      property_id: property.id,
      comparison_id: property.comparison_id,
      overall_score: s.overall_score,
      base_score: s.base_score,
      requirement_status: s.requirement_status,
      score_modifiers: s.score_modifiers,
      scoring_version: s.scoring_version,
      confidence: s.confidence,
      dimension_scores: s.dims,
      strongest_advantage: s.strongest_advantage,
      largest_tradeoff: s.largest_tradeoff,
      largest_unknown: s.largest_unknown,
      vibe_fit: vibeFits[property.id],
    };
    let { error } = await supabase.from('priority_fit_scores').insert(row);
    if (error && /(?:vibe_fit|base_score|requirement_status|score_modifiers|scoring_version).*column|column.*(?:vibe_fit|base_score|requirement_status|score_modifiers|scoring_version)/i.test(error.message ?? '')) {
      const compatibleRow = { ...row };
      delete compatibleRow.vibe_fit;
      delete compatibleRow.base_score;
      delete compatibleRow.requirement_status;
      delete compatibleRow.score_modifiers;
      delete compatibleRow.scoring_version;
      compatibleRow.dimension_scores = {
        ...s.dims,
        __scoring: {
          base_score: s.base_score,
          requirement_status: s.requirement_status,
          score_modifiers: s.score_modifiers,
          scoring_version: s.scoring_version,
          vibe_fit: vibeFits[property.id],
        },
      };
      ({ error } = await supabase.from('priority_fit_scores').insert(compatibleRow));
    }
    if (error) throw new Error(error.message);
    scores[property.id].vibe_fit = vibeFits[property.id];
  }

  return scores;
}

// Shared by POST /generate and by the "answer a question" recalculation flow —
// both need the exact same cost/commute/amenity/score refresh.
export async function regenerateComparison(comparisonId) {
  const properties = await loadProperties(comparisonId);
  if (properties.length < 1) {
    throw new Error('Need at least 1 property.');
  }

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('comparison_id', comparisonId)
    .maybeSingle();
  // Scoring needs the renter's priorities; without them the pipeline used to
  // crash deep inside with "Cannot read properties of null".
  if (!profile) {
    throw new Error('Set your priorities before running the comparison.');
  }

  await ensureGeocoded(properties, profile);

  const { costLineItemsByPropertyId, costSummaryByPropertyId } = await generateCosts(properties, profile);
  const commuteByPropertyId = await generateCommute(properties, profile);
  const { amenitiesByPropertyId, amenityCategories } = await generateAmenities(properties, profile);
  await generateQuestionsForAll(properties, costLineItemsByPropertyId, profile);

  const scores = await generatePriorityFit(properties, profile, {
    costLineItemsByPropertyId,
    costSummaryByPropertyId,
    commuteByPropertyId,
    amenitiesByPropertyId,
    amenityCategories,
  });

  const normalizedScores = Object.fromEntries(Object.entries(scores).map(([propertyId, score]) => [
    propertyId,
    { ...score, dimension_scores: score.dimension_scores ?? score.dims },
  ]));
  const resultsInsights = buildResultsInsights({
    properties,
    profile,
    scoresByPropertyId: normalizedScores,
    costLineItemsByPropertyId,
    costSummaryByPropertyId,
    commuteByPropertyId,
  });
  const resultsTake = await generateResultsTake(resultsInsights);

  const { data: storedComparison, error: comparisonReadError } = await supabase
    .from('comparisons')
    .select('decision_state')
    .eq('id', comparisonId)
    .maybeSingle();
  if (comparisonReadError) throw new Error(comparisonReadError.message);

  const { error: comparisonUpdateError } = await supabase
    .from('comparisons')
    .update({
      status: 'generated',
      decision_state: {
        ...(storedComparison?.decision_state ?? {}),
        stage: 'results',
        results_take: resultsTake,
      },
    })
    .eq('id', comparisonId);
  if (comparisonUpdateError) throw new Error(comparisonUpdateError.message);

  return {
    costLineItemsByPropertyId,
    costSummaryByPropertyId,
    commuteByPropertyId,
    amenitiesByPropertyId,
    scores,
    insights: resultsInsights,
    resultsTake,
  };
}
