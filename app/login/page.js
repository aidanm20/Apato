'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabaseBrowser';
import Blob from '@/components/Blob';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';

export default function LoginPage() {
  const router = useRouter();
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      const exists = await fetch('/api/auth/check-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      })
        .then((r) => r.json())
        .then((data) => data.exists)
        .catch(() => undefined);

      setBusy(false);
      if (exists === false) setError("We couldn't find an account with that email.");
      else if (exists === true) setError('Incorrect password.');
      else setError(error.message);
      return;
    }
    setBusy(false);
    router.push('/account');
    router.refresh();
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="10%" left="88%" color="iris" size={280} opacity={0.45} />
      <Blob top="85%" left="8%" color="zest" size={220} shape={1} opacity={0.35} />

      <div className="relative px-6 py-16 max-w-sm mx-auto">
        <h1 className="font-display font-extrabold text-2xl mb-6">
          <HandDrawnUnderline variant={2}>Log in</HandDrawnUnderline>
        </h1>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-bold mb-1">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border-2 border-ink bg-cream-raised rounded-full px-4 py-2.5 text-sm focus:outline-none focus:border-signal"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-bold mb-1">Password</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border-2 border-ink bg-cream-raised rounded-full px-4 py-2.5 text-sm focus:outline-none focus:border-signal"
            />
          </div>

          {error && <p className="text-coral text-sm font-semibold">{error}</p>}

          <button
            type="submit"
            disabled={busy || !email.trim() || !password}
            className="w-full bg-zest text-ink border-2 border-ink font-bold px-4 py-2.5 rounded-full hover:opacity-90 disabled:opacity-40 transition-opacity"
          >
            {busy ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <div className="mt-6 text-sm text-ink/65 space-y-1">
          <p>
            <Link href="/forgot-password" className="text-signal font-semibold underline">Forgot your password?</Link>
          </p>
          <p>
            Don&rsquo;t have an account?{' '}
            <Link href="/signup" className="text-signal font-semibold underline">Sign up</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
