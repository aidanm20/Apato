'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createSupabaseBrowserClient } from '@/lib/supabaseBrowser';

export default function AuthWidget() {
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [user, setUser] = useState(undefined); // undefined = loading, null = signed out

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  async function handleSignOut() {
    await supabase.auth.signOut();
  }

  if (user === undefined) return null;

  if (user) {
    return (
      <div className="flex items-center gap-3 text-sm">
        <span className="text-ink/65 hidden sm:inline">{user.email}</span>
        <button
          onClick={handleSignOut}
          className="text-ink font-bold hover:underline transition-colors"
        >
          Sign out
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      <Link
        href="/login"
        className="bg-zest text-ink border-2 border-ink font-bold px-4 py-2 rounded-full hover:opacity-90 transition-opacity text-center"
      >
        Log in
      </Link>
    </div>
  );
}
