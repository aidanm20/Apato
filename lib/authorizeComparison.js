import { supabase } from '@/lib/supabase';
import { getSessionToken } from '@/lib/session';

// Anonymous-only for now (Phase 2-6). Phase 7 adds a user_id check alongside
// the session_token check once accounts exist.
export async function authorizeComparison(comparisonId) {
  const sessionToken = await getSessionToken();
  if (!sessionToken) return null;

  const { data, error } = await supabase
    .from('comparisons')
    .select('*')
    .eq('id', comparisonId)
    .eq('session_token', sessionToken)
    .maybeSingle();

  if (error || !data) return null;
  return data;
}
