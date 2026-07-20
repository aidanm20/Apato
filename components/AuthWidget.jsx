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
        <span className="text-gray-500">{user.email}</span>
        <button onClick={handleSignOut} className="underline hover:no-underline">Sign out</button>
      </div>
    );
  }

  if (sent) {
    return <p className="text-sm text-gray-500">Check {email} for a sign-in link.</p>;
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      <input
        type="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="border border-gray-300 rounded px-2 py-1 text-sm w-48"
      />
      <button
        onClick={handleSendLink}
        disabled={busy || !email.trim()}
        className="border border-gray-300 rounded px-3 py-1 hover:bg-gray-50 disabled:opacity-50"
      >
        {busy ? 'Sending...' : 'Sign in'}
      </button>
      {error && <span className="text-red-600 text-xs">{error}</span>}
    </div>
  );
}
