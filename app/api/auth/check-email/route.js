import { z } from 'zod';
import { supabase as serviceSupabase } from '@/lib/supabase';

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

// Used only to give a specific "wrong email" vs "wrong password" message
// after a failed login. generateLink's "recovery" type only succeeds for an
// email that already has an account, and it never actually sends anything
// (just returns a link), so this has no side effects — but it does mean
// this endpoint reveals which emails are registered. Trade-off accepted for
// friendlier login errors on this app.
export async function POST(request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: 'Enter a valid email address.' }, { status: 400 });
  }
  const { email } = parsed.data;

  const { error } = await serviceSupabase.auth.admin.generateLink({
    type: 'recovery',
    email,
  });

  return Response.json({ exists: !error });
}
