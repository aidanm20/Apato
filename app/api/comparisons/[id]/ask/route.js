import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { summarizeCosts } from '@/lib/costEngine';
import { askAboutComparison } from '@/lib/askAgent';

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { message } = await request.json();
  if (!message?.trim()) {
    return Response.json({ error: 'message is required.' }, { status: 400 });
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
  const [costItemsRes, scoresRes, questionsRes] = await Promise.all([
    supabase.from('cost_line_items').select('*').in('property_id', propertyIds),
    supabase.from('priority_fit_scores').select('*').in('property_id', propertyIds),
    supabase.from('questions').select('*').in('property_id', propertyIds),
  ]);

  const groupBy = (rows, key) => {
    const map = {};
    for (const row of rows ?? []) (map[row[key]] ??= []).push(row);
    return map;
  };
  const costLineItemsByPropertyId = groupBy(costItemsRes.data, 'property_id');
  const costSummaryByPropertyId = Object.fromEntries(
    propertyIds.map((id) => [id, summarizeCosts(costLineItemsByPropertyId[id] ?? [], profile)])
  );
  const scoresByPropertyId = Object.fromEntries((scoresRes.data ?? []).map((s) => [s.property_id, s]));
  const questionsByPropertyId = groupBy(questionsRes.data, 'property_id');

  try {
    const result = await askAboutComparison(message, {
      properties: properties ?? [],
      profile,
      costSummaryByPropertyId,
      scoresByPropertyId,
      questionsByPropertyId,
    });
    return Response.json(result);
  } catch (err) {
    return Response.json({ error: err.message }, { status: 502 });
  }
}
