import { supabase } from '@/lib/supabase';
import { getOrCreateSessionToken, getSessionToken } from '@/lib/session';
import { getAuthUser } from '@/lib/supabaseServer';

export async function GET() {
  const [sessionToken, user] = await Promise.all([getSessionToken(), getAuthUser()]);
  if (!sessionToken && !user) {
    return Response.json({ comparisons: [] });
  }

  // Signed-in users see everything linked to their account (any browser/session);
  // anonymous visitors only see what's tied to this browser's session cookie.
  let query = supabase
    .from('comparisons')
    .select('*, comparison_properties(id, address, rent)')
    .order('updated_at', { ascending: false });

  query = user
    ? query.or(`user_id.eq.${user.id},session_token.eq.${sessionToken ?? ''}`)
    : query.eq('session_token', sessionToken);

  const { data: comparisons, error } = await query;

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  const allPropertyIds = (comparisons ?? []).flatMap((c) => c.comparison_properties.map((p) => p.id));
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
