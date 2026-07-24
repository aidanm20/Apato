import { supabase } from '@/lib/supabase';

export async function getProperties(comparisonId) {
  const { data } = await supabase
    .from('comparison_properties')
    .select('*')
    .eq('comparison_id', comparisonId)
    .order('position');
  return data ?? [];
}

export async function getOrCreateProfile(comparisonId) {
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
