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
  const { data: existing, error: readError } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('comparison_id', comparisonId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (existing) return existing;

  const { data: created, error: createError } = await supabase
    .from('user_profiles')
    .insert({ comparison_id: comparisonId })
    .select()
    .single();
  if (createError) throw new Error(createError.message);
  return created;
}
