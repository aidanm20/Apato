'use client';

import { useEffect, useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabaseBrowser';

export default function AuthWidget() {
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [user, setUser] = useState(undefined); // undefined = loading, null = signed out
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  async function handleSendLink() {
    if (!email.trim()) return;
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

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

  if (sent) {
    return <p className="text-sm text-ink/65">Check {email} for a sign-in link.</p>;
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      <input
        type="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="border-2 border-ink bg-cream-raised rounded-full px-3.5 py-2 text-sm w-40 sm:w-48 focus:outline-none focus:border-signal"
      />
      <button
        onClick={handleSendLink}
        disabled={busy || !email.trim()}
        className="bg-zest text-ink border-2 border-ink font-bold px-4 py-2 rounded-full hover:opacity-90 disabled:opacity-40 transition-opacity text-center"
      >
        {busy ? 'Sending…' : 'Log in'}
      </button>
      {error && <span className="text-coral text-xs">{error}</span>}
    </div>
  );
}
