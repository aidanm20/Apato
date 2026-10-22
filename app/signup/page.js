'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createSupabaseBrowserClient } from '@/lib/supabaseBrowser';
import Blob from '@/components/Blob';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';

const MIN_PASSWORD_LENGTH = 8;

export default function SignupPage() {
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || !password) return;

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    setError('');
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    // Supabase returns a fake success with no identities (and sends no email)
    // when the address is already registered, to avoid leaking which emails exist.
    if (data.user && data.user.identities?.length === 0) {
      setError('An account with this email already exists. Try logging in or resetting your password.');
      return;
    }
    // Email confirmation is disabled in the project: the user is signed in already.
    if (data.session) {
      window.location.href = '/account';
      return;
    }
    setSent(true);
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="10%" left="88%" color="coral" size={280} opacity={0.4} />
      <Blob top="85%" left="8%" color="signal" size={220} shape={2} opacity={0.3} />

      <div className="relative px-6 py-16 max-w-sm mx-auto">
        <h1 className="font-display font-extrabold text-2xl mb-6">
          <HandDrawnUnderline variant={1}>Sign up</HandDrawnUnderline>
        </h1>

        {sent ? (
          <p className="text-sm text-ink/65">
            Check <span className="font-semibold text-ink">{email}</span> for a confirmation link to finish creating your account.
          </p>
        ) : (
          <>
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
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full border-2 border-ink bg-cream-raised rounded-full px-4 py-2.5 text-sm focus:outline-none focus:border-signal"
                />
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-bold mb-1">Confirm password</label>
                <input
                  id="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full border-2 border-ink bg-cream-raised rounded-full px-4 py-2.5 text-sm focus:outline-none focus:border-signal"
                />
              </div>

              {error && <p className="text-coral text-sm font-semibold">{error}</p>}

              <button
                type="submit"
                disabled={busy || !email.trim() || !password}
                className="w-full bg-zest text-ink border-2 border-ink font-bold px-4 py-2.5 rounded-full hover:opacity-90 disabled:opacity-40 transition-opacity"
              >
                {busy ? 'Signing up…' : 'Sign up'}
              </button>
            </form>

            <p className="mt-6 text-sm text-ink/65">
              Already have an account?{' '}
              <Link href="/login" className="text-signal font-semibold underline">Log in</Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
