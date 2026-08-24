import { supabase } from '@/lib/supabase';
import { costLineItemsWithFallback, summarizeCosts } from '@/lib/costEngine';
import { buildResultsInsights } from '@/lib/resultsInsights';
import { SCORING_VERSION } from '@/lib/priorityFit';

function groupBy(rows, key) {
  const map = {};
  for (const row of rows ?? []) (map[row[key]] ??= []).push(row);
  return map;
}

export async function loadComparisonResults(comparison) {
  const comparisonId = comparison.id;
  const { data: properties } = await supabase.from('comparison_properties').select('*').eq('comparison_id', comparisonId).order('position');
  const { data: profile } = await supabase.from('user_profiles').select('*').eq('comparison_id', comparisonId).maybeSingle();
  const propertyIds = (properties ?? []).map((property) => property.id);
  const [costItemsRes, commuteRes, amenitiesRes, scoresRes, questionsRes, decisionStatusRes] = await Promise.all([
    supabase.from('cost_line_items').select('*').in('property_id', propertyIds),
    supabase.from('commute_results').select('*').in('property_id', propertyIds),
    supabase.from('nearby_amenities').select('*').in('property_id', propertyIds),
    supabase.from('priority_fit_scores').select('*').in('property_id', propertyIds),
    supabase.from('questions').select('*').in('property_id', propertyIds).order('created_at'),
    supabase.from('decision_status').select('*').in('property_id', propertyIds),
  ]);

  const costLineItemsByPropertyId = groupBy(costItemsRes.data, 'property_id');
  for (const property of properties ?? []) {
    costLineItemsByPropertyId[property.id] = costLineItemsWithFallback(property, profile, costLineItemsByPropertyId[property.id] ?? []);
  }
  const commuteByPropertyId = Object.fromEntries((commuteRes.data ?? []).map((commute) => [commute.property_id, commute]));
  const amenitiesByPropertyId = groupBy(amenitiesRes.data, 'property_id');
  const scoresByPropertyId = Object.fromEntries((scoresRes.data ?? []).map((score) => {
    const metadata = score.dimension_scores?.__scoring ?? {};
    const dimensionScores = { ...(score.dimension_scores ?? {}) };
    delete dimensionScores.__scoring;
    return [score.property_id, {
      ...score,
      dimension_scores: dimensionScores,
      base_score: score.base_score ?? metadata.base_score ?? score.overall_score,
      requirement_status: score.requirement_status ?? metadata.requirement_status ?? 'clear',
      score_modifiers: score.score_modifiers ?? metadata.score_modifiers ?? [],
      scoring_version: score.scoring_version ?? metadata.scoring_version ?? 1,
      vibe_fit: score.vibe_fit ?? metadata.vibe_fit ?? null,
    }];
  }));
  const questionsByPropertyId = groupBy(questionsRes.data, 'property_id');
  const decisionStatusByPropertyId = Object.fromEntries((decisionStatusRes.data ?? []).map((item) => [item.property_id, item.status]));
  const costSummaryByPropertyId = Object.fromEntries(propertyIds.map((propertyId) => [
    propertyId,
    summarizeCosts(costLineItemsByPropertyId[propertyId] ?? [], profile),
  ]));
  const insights = buildResultsInsights({
    properties: properties ?? [],
    profile: profile ?? {},
    scoresByPropertyId,
    costLineItemsByPropertyId,
    costSummaryByPropertyId,
    commuteByPropertyId,
  });
  const needsScoringUpgrade = propertyIds.length > 0 && propertyIds.some((propertyId) => Number(scoresByPropertyId[propertyId]?.scoring_version ?? 1) < SCORING_VERSION);
  const { data: share } = await supabase.from('comparison_shares').select('id').eq('comparison_id', comparisonId).eq('enabled', true).maybeSingle();
  const { data: sharedFeedback } = share
    ? await supabase.from('comparison_share_feedback').select('id, property_id, question_id, kind, author_name, body, created_at').eq('share_id', share.id).order('created_at')
    : { data: [] };

  return {
    comparison: { ...comparison, results_take: comparison.results_take ?? comparison.decision_state?.results_take ?? null },
    profile: profile ?? null,
    properties: properties ?? [],
    costLineItemsByPropertyId,
    costSummaryByPropertyId,
    commuteByPropertyId,
    amenitiesByPropertyId,
    scoresByPropertyId,
    questionsByPropertyId,
    decisionStatusByPropertyId,
    sharedFeedback: sharedFeedback ?? [],
    insights,
    needsScoringUpgrade,
  };
}

export function publicResultsData(data) {
  const profile = data.profile ?? {};
  const shareable = { ...data };
  delete shareable.sharedFeedback;
  const questionsByPropertyId = Object.fromEntries(Object.entries(data.questionsByPropertyId ?? {}).map(([propertyId, questions]) => [
    propertyId,
    questions
      .filter((question) => question.status === 'open')
      .map(({ id, property_id, question_text, status }) => ({ id, property_id, question_text, status })),
  ]));
  const commuteByPropertyId = Object.fromEntries(Object.entries(data.commuteByPropertyId ?? {}).map(([propertyId, commute]) => [
    propertyId,
    {
      property_id: propertyId,
      duration_minutes: commute.duration_minutes,
      distance: commute.distance,
      mode: commute.mode,
      provider: commute.provider,
    },
  ]));
  return {
    ...shareable,
    comparison: {
      id: data.comparison.id,
      name: data.comparison.name,
      mode: data.comparison.mode,
      status: data.comparison.status,
      results_take: data.comparison.results_take,
    },
    profile: {
      commute_mode: profile.commute_mode,
      must_haves: profile.must_haves ?? [],
      avoid_conditions: profile.avoid_conditions ?? [],
      lifestyle_preferences: profile.lifestyle_preferences ?? {},
      has_pet: Boolean(profile.has_pet),
      needs_parking: Boolean(profile.needs_parking),
    },
    questionsByPropertyId,
    commuteByPropertyId,
    decisionStatusByPropertyId: {},
    needsScoringUpgrade: false,
  };
}
