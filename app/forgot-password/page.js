'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createSupabaseBrowserClient } from '@/lib/supabaseBrowser';
import Blob from '@/components/Blob';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';

export default function ForgotPasswordPage() {
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setSent(true);
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="10%" left="88%" color="zest" size={260} opacity={0.4} />

      <div className="relative px-6 py-16 max-w-sm mx-auto">
        <h1 className="font-display font-extrabold text-2xl mb-6">
          <HandDrawnUnderline variant={2}>Reset your password</HandDrawnUnderline>
        </h1>

        {sent ? (
          <p className="text-sm text-ink/65">
            Check <span className="font-semibold text-ink">{email}</span> for a link to reset your password.
          </p>
        ) : (
          <>
            <p className="text-sm text-ink/65 mb-4">
              Enter the email on your account and we&rsquo;ll send you a link to reset your password.
            </p>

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

              {error && <p className="text-coral text-sm font-semibold">{error}</p>}

              <button
                type="submit"
                disabled={busy || !email.trim()}
                className="w-full bg-zest text-ink border-2 border-ink font-bold px-4 py-2.5 rounded-full hover:opacity-90 disabled:opacity-40 transition-opacity"
              >
                {busy ? 'Sending…' : 'Send reset link'}
              </button>
            </form>

            <p className="mt-6 text-sm text-ink/65">
              <Link href="/login" className="text-signal font-semibold underline">Back to log in</Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
