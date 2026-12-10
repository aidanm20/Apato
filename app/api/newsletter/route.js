import { z } from 'zod';
import { Resend } from 'resend';
import { supabase } from '@/lib/supabase';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

export async function POST(request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: 'Enter a valid email address.' }, { status: 400 });
  }
  const { email } = parsed.data;

  // Only a new (or returning) subscriber gets the welcome email; re-posting an
  // address that is already subscribed must not send it again, or this
  // unauthenticated endpoint could be used to flood someone's inbox.
  const { data: existing } = await supabase
    .from('newsletter_subscribers')
    .select('email, unsubscribed_at')
    .eq('email', email)
    .maybeSingle();
  const alreadySubscribed = Boolean(existing && !existing.unsubscribed_at);

  const { error } = alreadySubscribed
    ? { error: null }
    : await supabase
      .from('newsletter_subscribers')
      .upsert({ email, unsubscribed_at: null }, { onConflict: 'email' });

  if (error) {
    return Response.json({ error: 'Something went wrong. Try again.' }, { status: 500 });
  }

  // Welcome email is best-effort — don't fail the signup if Resend isn't
  // configured yet or the send fails.
  if (resend && !alreadySubscribed) {
    try {
      await resend.emails.send({
        from: 'Apato <onboarding@resend.dev>',
        to: email,
        subject: "You're on the list",
        text: "Thanks for signing up. We'll email you when we have something worth reading.",
      });
    } catch (err) {
      console.error('newsletter welcome email failed', err);
    }
  }

  return Response.json({ ok: true });
}
