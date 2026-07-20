import { supabase } from '@/lib/supabase';
import { getOrCreateSessionToken } from '@/lib/session';

export async function POST() {
  const sessionToken = await getOrCreateSessionToken();

  const { data, error } = await supabase
    .from('comparisons')
    .insert({ session_token: sessionToken, status: 'draft' })
    .select()
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ comparison: data });
}
