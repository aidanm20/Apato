'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabaseBrowser';
import Blob from '@/components/Blob';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';

const MIN_PASSWORD_LENGTH = 8;

export default function ResetPasswordPage() {
  const router = useRouter();
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    // The reset-password link lands here with a recovery token in the URL;
    // @supabase/ssr's browser client exchanges it for a session automatically
    // and fires PASSWORD_RECOVERY once that session is ready.
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!password) return;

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
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setDone(true);
    setTimeout(() => {
      router.push('/account');
      router.refresh();
    }, 1500);
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="10%" left="88%" color="iris" size={260} opacity={0.4} />

      <div className="relative px-6 py-16 max-w-sm mx-auto">
        <h1 className="font-display font-extrabold text-2xl mb-6">
          <HandDrawnUnderline variant={2}>Set a new password</HandDrawnUnderline>
        </h1>

        {done ? (
          <p className="text-sm text-ink/65">Password updated. Redirecting…</p>
        ) : !ready ? (
          <p className="text-sm text-ink/65">Verifying your reset link…</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="password" className="block text-sm font-bold mb-1">New password</label>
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
              <label htmlFor="confirmPassword" className="block text-sm font-bold mb-1">Confirm new password</label>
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
              disabled={busy || !password}
              className="w-full bg-zest text-ink border-2 border-ink font-bold px-4 py-2.5 rounded-full hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              {busy ? 'Updating…' : 'Update password'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
