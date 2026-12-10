import { supabase } from '@/lib/supabase';
import { getOrCreateSessionToken, getSessionToken } from '@/lib/session';
import { getAuthUser } from '@/lib/supabaseServer';

// A comparison is only worth showing/keeping once it has enough properties to
// actually be useful for its mode — otherwise it's just the empty shell left
// behind by clicking "Start a New Comparison" and never finishing the import.
const MIN_PROPERTIES_FOR_MODE = {
  comparison: 2,
  single_listing_fit: 1,
};

export async function GET() {
  const [sessionToken, user] = await Promise.all([getSessionToken(), getAuthUser()]);
  if (!sessionToken && !user) {
    return Response.json({ comparisons: [] });
  }

  // Signed-in users see everything linked to their account (any browser/session);
  // anonymous visitors only see what's tied to this browser's session cookie.
  let query = supabase
    .from('comparisons')
    .select('*, comparison_properties(id, nickname, address, rent, image_urls, source, source_url, position)')
    .order('updated_at', { ascending: false });

  // Both values are validated UUIDs (getSessionToken rejects anything else),
  // so nothing client-controlled can add extra clauses to this filter.
  query = user && sessionToken
    ? query.or(`user_id.eq.${user.id},session_token.eq.${sessionToken}`)
    : user
      ? query.eq('user_id', user.id)
      : query.eq('session_token', sessionToken);

  const { data: allComparisons, error } = await query;

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  // Drafts that never reached their mode's minimum property count are
  // abandoned shells, not real Comparisons — don't show them...
  const comparisons = (allComparisons ?? []).filter((c) => {
    if (c.status !== 'draft') return true;
    const min = MIN_PROPERTIES_FOR_MODE[c.mode] ?? 1;
    return c.comparison_properties.length >= min;
  });

  // ...and since they hold no user-entered data, quietly delete the fully
  // empty ones (0 properties) so they don't pile up in the database either.
  const abandonedIds = (allComparisons ?? [])
    .filter((c) => c.status === 'draft' && c.comparison_properties.length === 0)
    .map((c) => c.id);
  if (abandonedIds.length) {
    supabase.from('comparisons').delete().in('id', abandonedIds).then(() => {});
  }

  const allPropertyIds = comparisons.flatMap((c) => c.comparison_properties.map((p) => p.id));
  const { data: scores } = allPropertyIds.length
    ? await supabase.from('priority_fit_scores').select('property_id, overall_score').in('property_id', allPropertyIds)
    : { data: [] };
  const scoreByPropertyId = Object.fromEntries((scores ?? []).map((score) => [score.property_id, Number(score.overall_score)]));

  const enriched = (comparisons ?? []).map((c) => ({
    ...c,
    comparison_properties: [...c.comparison_properties].sort((left, right) => left.position - right.position),
    ...(() => {
      if (c.status !== 'generated' || c.comparison_properties.length < 2) return { winnerPropertyIds: [], resultOutcome: null };
      const ranked = c.comparison_properties
        .map((property) => ({ id: property.id, score: scoreByPropertyId[property.id] }))
        .filter((item) => Number.isFinite(item.score))
        .sort((left, right) => right.score - left.score);
      if (!ranked.length) return { winnerPropertyIds: [], crownByPropertyId: {}, resultOutcome: null };
      const winnerPropertyIds = ranked.filter((item) => ranked[0].score - item.score <= 3).map((item) => item.id);
      const crownByPropertyId = winnerPropertyIds.length === 1
        ? { [ranked[0].id]: 'gold', ...(ranked[1]?.id ? { [ranked[1].id]: 'silver' } : {}) }
        : Object.fromEntries(winnerPropertyIds.map((propertyId) => [propertyId, 'tie']));
      return winnerPropertyIds.length === 1
        ? { winnerPropertyIds, crownByPropertyId, resultOutcome: 'winner' }
        : { winnerPropertyIds: [], crownByPropertyId, resultOutcome: 'tie' };
    })(),
  }));

  return Response.json({ comparisons: enriched });
}

export async function POST(request) {
  const [sessionToken, user] = await Promise.all([getOrCreateSessionToken(), getAuthUser()]);
  const body = await request.json().catch(() => ({}));
  const mode = body.mode === 'single_listing_fit' ? 'single_listing_fit' : 'comparison';

  const { data, error } = await supabase
    .from('comparisons')
    .insert({ session_token: sessionToken, user_id: user?.id ?? null, status: 'draft', mode })
    .select()
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ comparison: data });
}
