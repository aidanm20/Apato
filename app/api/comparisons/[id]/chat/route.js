import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { computeDiff, nextChatTurn } from '@/lib/comparisonAI';

const PROFILE_FIELDS = [
  'commute_destination_address', 'commute_mode', 'household', 'has_pet', 'pet_details',
  'needs_parking', 'monthly_budget', 'movein_budget', 'must_haves', 'priorities',
  'avoid_conditions', 'detail_level', 'free_text_notes',
];

async function getProperties(comparisonId) {
  const { data } = await supabase
    .from('comparison_properties')
    .select('*')
    .eq('comparison_id', comparisonId)
    .order('position');
  return data ?? [];
}

async function getHistory(comparisonId) {
  const { data } = await supabase
    .from('conversation_messages')
    .select('*')
    .eq('comparison_id', comparisonId)
    .order('created_at');
  return data ?? [];
}

async function getOrCreateProfile(comparisonId) {
  const { data: existing } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('comparison_id', comparisonId)
    .maybeSingle();
  if (existing) return existing;

  const { data: created } = await supabase
    .from('user_profiles')
    .insert({ comparison_id: comparisonId })
    .select()
    .single();
  return created;
}

export async function GET(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const history = await getHistory(comparisonId);
  const { data: profile } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('comparison_id', comparisonId)
    .maybeSingle();

  return Response.json({ history, profile: profile ?? null });
}

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { message } = await request.json();

  const properties = await getProperties(comparisonId);
  if (properties.length < 2) {
    return Response.json({ error: 'Need at least 2 confirmed properties before starting the conversation.' }, { status: 400 });
  }

  if (message) {
    await supabase.from('conversation_messages').insert({
      comparison_id: comparisonId,
      role: 'user',
      content: message,
    });
  }

  const [diff, history, profile] = await Promise.all([
    computeDiff(properties),
    getHistory(comparisonId),
    getOrCreateProfile(comparisonId),
  ]);

  let turn;
  try {
    turn = await nextChatTurn({ properties, diff, history, userMessage: message ?? null });
  } catch (err) {
    return Response.json({ error: `Chat turn failed: ${err.message}` }, { status: 502 });
  }

  await supabase.from('conversation_messages').insert({
    comparison_id: comparisonId,
    role: 'assistant',
    content: turn.message,
    options: turn.options ?? [],
  });

  const profileUpdates = { updated_at: new Date().toISOString() };
  for (const field of PROFILE_FIELDS) {
    const value = turn.profile_updates?.[field];
    if (value !== null && value !== undefined) profileUpdates[field] = value;
  }

  const { data: updatedProfile } = await supabase
    .from('user_profiles')
    .update(profileUpdates)
    .eq('comparison_id', comparisonId)
    .select()
    .single();

  if (comparison.status === 'draft') {
    await supabase.from('comparisons').update({ status: 'conversation' }).eq('id', comparisonId);
  }

  return Response.json({
    message: { role: 'assistant', content: turn.message, options: turn.options ?? [] },
    done: !!turn.done,
    profile: updatedProfile ?? profile,
  });
}
