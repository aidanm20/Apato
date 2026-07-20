import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

// Auth-aware Supabase client for Server Components and Route Handlers — uses
// the anon key + the user's auth cookies, unlike lib/supabase.js which uses
// the service role key and bypasses RLS entirely for app-managed authorization.
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component render (not a Route Handler) —
            // middleware.js handles session refresh in that case instead.
          }
        },
      },
    }
  );
}

export async function getAuthUser() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user ?? null;
}
