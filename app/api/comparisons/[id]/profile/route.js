import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';

const EDITABLE_FIELDS = [
  'commute_destination_address', 'commute_mode', 'household', 'has_pet', 'pet_details',
  'needs_parking', 'parking_preferences', 'monthly_budget', 'movein_budget', 'must_haves', 'priorities',
  'avoid_conditions', 'detail_level', 'free_text_notes', 'confirmed',
  'structured_requirements', 'pairwise_preferences',
  'lifestyle_preferences',
  'home_preferences',
];

export async function GET(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('comparison_id', comparisonId)
    .maybeSingle();

  return Response.json({ profile: profile ?? null, status: comparison.status });
}

export async function PATCH(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const body = await request.json();
  const updates = { updated_at: new Date().toISOString() };
  for (const field of EDITABLE_FIELDS) {
    if (body[field] !== undefined) updates[field] = body[field];
  }

  if (body.commute_destination_address !== undefined) {
    const { data: currentProfile } = await supabase
      .from('user_profiles')
      .select('commute_destination_address')
      .eq('comparison_id', comparisonId)
      .maybeSingle();
    if (body.commute_destination_address !== currentProfile?.commute_destination_address) {
      updates.commute_lat = null;
      updates.commute_lng = null;
    }
  }

  const { data: profile, error } = await supabase
    .from('user_profiles')
    .update(updates)
    .eq('comparison_id', comparisonId)
    .select()
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  if (updates.confirmed === true) {
    await supabase.from('comparisons').update({ status: 'profile_confirmed' }).eq('id', comparisonId);
  }

  return Response.json({ profile });
}
