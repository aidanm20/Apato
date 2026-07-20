import { supabase } from '@/lib/supabase';
import { getSessionToken } from '@/lib/session';
import { getAuthUser } from '@/lib/supabaseServer';

// Matches by session_token (anonymous flow, Phase 2-6) OR by user_id (signed-in
// accounts, Phase 7) — a signed-in user can reach comparisons linked to their
// account even from a browser/session that doesn't hold the original cookie.
export async function authorizeComparison(comparisonId) {
  const [sessionToken, user] = await Promise.all([getSessionToken(), getAuthUser()]);
  if (!sessionToken && !user) return null;

  const { data, error } = await supabase
    .from('comparisons')
    .select('*')
    .eq('id', comparisonId)
    .maybeSingle();

  if (error || !data) return null;

  const ownsBySession = sessionToken && data.session_token === sessionToken;
  const ownsByUser = user && data.user_id === user.id;
  if (!ownsBySession && !ownsByUser) return null;

  return data;
}
