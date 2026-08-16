import { supabase } from '@/lib/supabase';
import { getOrCreateSessionToken, getSessionToken } from '@/lib/session';
import { getAuthUser } from '@/lib/supabaseServer';

// A comparison is only worth showing/keeping once it has enough properties to
// actually be useful for its mode — otherwise it's just the empty shell left
// behind by clicking "Start a New Rental Case" and never finishing the import.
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
    .select('*, comparison_properties(id, nickname, address, rent)')
    .order('updated_at', { ascending: false });

  query = user
    ? query.or(`user_id.eq.${user.id},session_token.eq.${sessionToken ?? ''}`)
    : query.eq('session_token', sessionToken);

  const { data: allComparisons, error } = await query;

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  // Drafts that never reached their mode's minimum property count are
  // abandoned shells, not real Rental Cases — don't show them...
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
  const [questionsRes, statusRes] = await Promise.all([
    allPropertyIds.length
      ? supabase.from('questions').select('property_id').in('property_id', allPropertyIds).eq('status', 'open')
      : { data: [] },
    allPropertyIds.length
      ? supabase.from('decision_status').select('property_id, status').in('property_id', allPropertyIds)
      : { data: [] },
  ]);

  const openQuestionsByProperty = {};
  for (const q of questionsRes.data ?? []) {
    openQuestionsByProperty[q.property_id] = (openQuestionsByProperty[q.property_id] ?? 0) + 1;
  }
  const statusByProperty = Object.fromEntries((statusRes.data ?? []).map((s) => [s.property_id, s.status]));

  const enriched = (comparisons ?? []).map((c) => ({
    ...c,
    comparison_properties: c.comparison_properties.map((p) => ({
      ...p,
      openQuestionCount: openQuestionsByProperty[p.id] ?? 0,
      decisionStatus: statusByProperty[p.id] ?? null,
    })),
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
