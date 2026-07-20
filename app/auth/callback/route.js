import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { supabase as serviceSupabase } from '@/lib/supabase';
import { getSessionToken } from '@/lib/session';
import { NextResponse } from 'next/server';

export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data.user) {
      // Fold any comparisons started anonymously in this browser into the
      // now-authenticated account (Section VIII: "anonymous session -> account upgrade").
      const sessionToken = await getSessionToken();
      if (sessionToken) {
        await serviceSupabase
          .from('comparisons')
          .update({ user_id: data.user.id })
          .eq('session_token', sessionToken)
          .is('user_id', null);
      }
    }
  }

  return NextResponse.redirect(`${origin}/account`);
}
