'use client';

import { useState } from 'react';
import Chip from '@/components/Chip';
import RLButton from '@/components/RLButton';
import IconBadge from '@/components/IconBadge';

const SUGGESTIONS = [
  'Why is one property ranked above the others?',
  'Which data is confirmed and which is estimated?',
  'Summarize the results in 30 seconds.',
];

export default function AIAgentPanel({ comparisonId }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(text) {
    if (!text.trim() || busy) return;
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setInput('');
    setBusy(true);
    try {
      const res = await fetch(`/api/comparisons/${comparisonId}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      });
      const data = await res.json();
      const content = res.ok
        ? [data.answer, data.uncertainty_note].filter(Boolean).join(' ')
        : `Error: ${data.error}`;
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content,
        nextAction: data.next_action,
      }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-cream-raised border-2 border-ink rounded-2xl p-5">
      <div className="flex items-center gap-2.5 mb-1">
        <IconBadge icon="match" color="signal" size={30} />
        <h2 className="font-display font-bold text-lg">Ask About This Comparison</h2>
      </div>
      <p className="text-sm text-ink/60 mb-3">
        Grounded in your actual data — it will tell you what&rsquo;s confirmed vs. estimated, and won&rsquo;t invent facts.
      </p>

      {messages.length === 0 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {SUGGESTIONS.map((s) => (
            <Chip key={s} label={s} onClick={() => send(s)} size="xs" />
          ))}
        </div>
      )}

      <div className="space-y-2 mb-3 max-h-72 overflow-y-auto">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm border-2 border-ink ${m.role === 'user' ? 'bg-iris text-white' : 'bg-cream text-ink'}`}>
              {m.content}
            </div>
          </div>
        ))}
        {busy && <p className="text-xs text-ink/65">Thinking...</p>}
      </div>

      <div className="flex gap-2">
        <input
          className="flex-1 border-2 border-ink bg-cream-raised rounded-full px-4 py-2 text-sm focus:outline-none focus:border-signal"
          placeholder="Ask a question about this comparison..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send(input)}
          disabled={busy}
        />
        <RLButton onClick={() => send(input)} disabled={busy || !input.trim()}>Send</RLButton>
      </div>
    </section>
  );
}
