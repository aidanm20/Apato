'use client';

import { useState } from 'react';

export default function NewsletterSignup() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('idle'); // idle | busy | done | error
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || status === 'busy') return;
    setStatus('busy');
    setError('');

    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong.');
      setStatus('done');
    } catch (err) {
      setStatus('error');
      setError(err.message);
    }
  }

  if (status === 'done') {
    return (
      <p className="text-sm text-ink/70 font-semibold">You&rsquo;re on the list — thanks!</p>
    );
  }

  return (
    <div className="w-full max-w-md">
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
        <input
          type="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="flex-1 border-2 border-ink bg-cream-raised rounded-full px-4 py-3 text-sm focus:outline-none focus:border-signal"
        />
        <button
          type="submit"
          disabled={status === 'busy' || !email.trim()}
          className="bg-zest text-ink border-2 border-ink font-bold px-6 py-3 rounded-full shadow-[var(--shadow-sticker)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[var(--shadow-sticker-sm)] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:opacity-40 transition-all duration-150 text-center whitespace-nowrap"
        >
          {status === 'busy' ? 'Signing up…' : 'Sign up'}
        </button>
      </form>
      {status === 'error' && <p className="text-coral text-xs mt-2">{error}</p>}
    </div>
  );
}
