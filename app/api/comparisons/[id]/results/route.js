import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { costLineItemsWithFallback, summarizeCosts } from '@/lib/costEngine';
import { buildResultsInsights } from '@/lib/resultsInsights';
import { SCORING_VERSION } from '@/lib/priorityFit';

export async function GET(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { data: properties } = await supabase
    .from('comparison_properties')
    .select('*')
    .eq('comparison_id', comparisonId)
    .order('position');

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('comparison_id', comparisonId)
    .maybeSingle();

  const propertyIds = (properties ?? []).map((p) => p.id);

  const [costItemsRes, commuteRes, amenitiesRes, scoresRes, questionsRes, decisionStatusRes] = await Promise.all([
    supabase.from('cost_line_items').select('*').in('property_id', propertyIds),
    supabase.from('commute_results').select('*').in('property_id', propertyIds),
    supabase.from('nearby_amenities').select('*').in('property_id', propertyIds),
    supabase.from('priority_fit_scores').select('*').in('property_id', propertyIds),
    supabase.from('questions').select('*').in('property_id', propertyIds).order('created_at'),
    supabase.from('decision_status').select('*').in('property_id', propertyIds),
  ]);

  const groupBy = (rows, key) => {
    const map = {};
    for (const row of rows ?? []) {
      (map[row[key]] ??= []).push(row);
    }
    return map;
  };

  const costLineItemsByPropertyId = groupBy(costItemsRes.data, 'property_id');
  for (const property of properties ?? []) {
    costLineItemsByPropertyId[property.id] = costLineItemsWithFallback(
      property,
      profile,
      costLineItemsByPropertyId[property.id] ?? [],
    );
  }
  const commuteByPropertyId = Object.fromEntries(
    (commuteRes.data ?? []).map((c) => [c.property_id, c])
  );
  const amenitiesByPropertyId = groupBy(amenitiesRes.data, 'property_id');
  const scoresByPropertyId = Object.fromEntries(
    (scoresRes.data ?? []).map((score) => {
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
    })
  );
  const questionsByPropertyId = groupBy(questionsRes.data, 'property_id');
  const decisionStatusByPropertyId = Object.fromEntries(
    (decisionStatusRes.data ?? []).map((d) => [d.property_id, d.status])
  );

  const costSummaryByPropertyId = {};
  for (const id of propertyIds) {
    costSummaryByPropertyId[id] = summarizeCosts(costLineItemsByPropertyId[id] ?? [], profile);
  }

  const insights = buildResultsInsights({
    properties: properties ?? [],
    profile: profile ?? {},
    scoresByPropertyId,
    costLineItemsByPropertyId,
    costSummaryByPropertyId,
    commuteByPropertyId,
  });
  const needsScoringUpgrade = propertyIds.length > 0 && propertyIds.some((id) => (
    Number(scoresByPropertyId[id]?.scoring_version ?? 1) < SCORING_VERSION
  ));

  return Response.json({
    comparison: {
      ...comparison,
      results_take: comparison.results_take ?? comparison.decision_state?.results_take ?? null,
    },
    profile: profile ?? null,
    properties: properties ?? [],
    costLineItemsByPropertyId,
    costSummaryByPropertyId,
    commuteByPropertyId,
    amenitiesByPropertyId,
    scoresByPropertyId,
    questionsByPropertyId,
    decisionStatusByPropertyId,
    insights,
    needsScoringUpgrade,
  });
}
