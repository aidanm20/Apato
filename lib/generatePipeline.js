import { supabase } from '@/lib/supabase';
import { geocodeAddress, getCommute } from '@/lib/mapbox';
import { getNearbyAmenities } from '@/lib/places';
import { computeAllCostLineItems, summarizeCosts } from '@/lib/costEngine';
import { computePriorityFit } from '@/lib/priorityFit';
import { matchAmenityCategories } from '@/lib/amenityCategories';
import { generateQuestions } from '@/lib/questionGen';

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
    const coords = await geocodeAddress(profile.commute_destination_address);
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
    await supabase.from('cost_line_items').delete().eq('property_id', property.id);
    if (items.length > 0) {
      await supabase.from('cost_line_items').insert(items.map((i) => ({ ...i, property_id: property.id })));
    }
    costLineItemsByPropertyId[property.id] = items;
    costSummaryByPropertyId[property.id] = summarizeCosts(items);
  }

  return { costLineItemsByPropertyId, costSummaryByPropertyId };
}

async function generateCommute(properties, profile) {
  const commuteByPropertyId = {};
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
      mode: commute.mode,
      distance: commute.distanceMeters,
      duration_minutes: commute.durationMinutes,
    });
    commuteByPropertyId[property.id] = commute;
  }

  return commuteByPropertyId;
}

async function generateAmenities(properties, profile) {
  const amenityCategories = matchAmenityCategories(profile?.priorities);
  const amenitiesByPropertyId = {};

  for (const property of properties) {
    amenitiesByPropertyId[property.id] = {};
    await supabase.from('nearby_amenities').delete().eq('property_id', property.id);
    if (property.lat == null) continue;

    for (const category of amenityCategories) {
      let results;
      try {
        results = await getNearbyAmenities({ lat: property.lat, lng: property.lng, category: category.type });
      } catch (err) {
        console.error(`Amenity lookup failed for ${category.type} on property ${property.id}:`, err.message);
        continue;
      }
      amenitiesByPropertyId[property.id][category.type] = results;
      if (results.length > 0) {
        await supabase.from('nearby_amenities').insert(
          results.slice(0, 5).map((r) => ({
            property_id: property.id,
            category: category.type,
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

async function generateQuestionsForAll(properties, costLineItemsByPropertyId) {
  for (const property of properties) {
    await supabase.from('questions')
      .delete()
      .eq('property_id', property.id)
      .eq('created_by', 'ai')
      .eq('status', 'open');

    let questions = [];
    try {
      questions = await generateQuestions(property, costLineItemsByPropertyId[property.id] ?? []);
    } catch {
      questions = [];
    }
    if (questions.length > 0) {
      await supabase.from('questions').insert(
        questions.map((q) => ({ property_id: property.id, question_text: q, created_by: 'ai', status: 'open' }))
      );
    }
  }
}

async function generatePriorityFit(properties, profile, context) {
  const scores = computePriorityFit(properties, profile, context);

  for (const property of properties) {
    await supabase.from('priority_fit_scores').delete().eq('property_id', property.id);
    const s = scores[property.id];
    await supabase.from('priority_fit_scores').insert({
      property_id: property.id,
      comparison_id: property.comparison_id,
      overall_score: s.overall_score,
      confidence: s.confidence,
      dimension_scores: s.dims,
      strongest_advantage: s.strongest_advantage,
      largest_tradeoff: s.largest_tradeoff,
      largest_unknown: s.largest_unknown,
    });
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

  await ensureGeocoded(properties, profile);

  const { costLineItemsByPropertyId, costSummaryByPropertyId } = await generateCosts(properties, profile);
  const commuteByPropertyId = await generateCommute(properties, profile);
  const { amenitiesByPropertyId, amenityCategories } = await generateAmenities(properties, profile);
  await generateQuestionsForAll(properties, costLineItemsByPropertyId);

  const scores = await generatePriorityFit(properties, profile, {
    costLineItemsByPropertyId,
    costSummaryByPropertyId,
    commuteByPropertyId,
    amenitiesByPropertyId,
    amenityCategories,
  });

  await supabase.from('comparisons').update({ status: 'generated' }).eq('id', comparisonId);

  return {
    costLineItemsByPropertyId,
    costSummaryByPropertyId,
    commuteByPropertyId,
    amenitiesByPropertyId,
    scores,
  };
}
