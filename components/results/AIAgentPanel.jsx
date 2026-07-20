'use client';

import { useState } from 'react';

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
      setMessages((prev) => [...prev, { role: 'assistant', content: res.ok ? data.reply : `Error: ${data.error}` }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border rounded-xl p-4">
      <h2 className="text-lg font-semibold mb-1">Ask About This Comparison</h2>
      <p className="text-sm text-gray-500 mb-3">
        Grounded in your actual data — it will tell you what&rsquo;s confirmed vs. estimated, and won&rsquo;t invent facts.
      </p>

      {messages.length === 0 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => send(s)}
              className="text-xs border border-gray-300 rounded-full px-3 py-1.5 hover:bg-gray-50"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-2 mb-3 max-h-72 overflow-y-auto">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.role === 'user' ? 'bg-black text-white' : 'bg-gray-100 text-gray-800'}`}>
              {m.content}
            </div>
          </div>
        ))}
        {busy && <p className="text-xs text-gray-400">Thinking...</p>}
      </div>

      <div className="flex gap-2">
        <input
          className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
          placeholder="Ask a question about this comparison..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send(input)}
          disabled={busy}
        />
        <button
          onClick={() => send(input)}
          disabled={busy || !input.trim()}
          className="bg-black text-white px-4 py-2 rounded-lg text-sm hover:bg-gray-800 disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </section>
  );
}
