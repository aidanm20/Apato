'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

export default function ChatPage() {
  const { id } = useParams();
  const router = useRouter();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const startedRef = useRef(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    fetch(`/api/comparisons/${id}/chat`)
      .then((r) => r.json())
      .then((data) => {
        if (data.history?.length) {
          setMessages(data.history);
        } else {
          sendTurn(null);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function sendTurn(message) {
    setBusy(true);
    setError('');
    if (message) {
      setMessages((prev) => [...prev, { role: 'user', content: message }]);
    }
    try {
      const res = await fetch(`/api/comparisons/${id}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMessages((prev) => [...prev, data.message]);
      setDone(data.done);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function handleSend() {
    if (!input.trim() || busy) return;
    const text = input.trim();
    setInput('');
    sendTurn(text);
  }

  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');

  return (
    <main className="min-h-screen px-6 py-8 max-w-2xl mx-auto flex flex-col h-screen">
      <h1 className="text-xl font-bold mb-1">A Few Quick Questions</h1>
      <p className="text-sm text-gray-500 mb-4">
        We only ask what could actually change your comparison.
      </p>

      <div className="flex-1 overflow-y-auto space-y-3 pb-4">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${
                m.role === 'user' ? 'bg-black text-white' : 'bg-gray-100 text-gray-800'
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {busy && <p className="text-xs text-gray-400">Thinking...</p>}
        <div ref={bottomRef} />
      </div>

      {error && <p className="text-sm text-red-600 mb-2">{error}</p>}

      {done ? (
        <button
          onClick={() => router.push(`/compare/${id}/profile`)}
          className="bg-black text-white px-4 py-2 rounded-lg font-medium hover:bg-gray-800"
        >
          Review What We Understood
        </button>
      ) : (
        <div>
          {lastAssistant?.options?.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2">
              {lastAssistant.options.map((opt) => (
                <button
                  key={opt}
                  onClick={() => sendTurn(opt)}
                  disabled={busy}
                  className="text-sm border border-gray-300 rounded-full px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50"
                >
                  {opt}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <input
              className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Type your answer..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              disabled={busy}
            />
            <button
              onClick={handleSend}
              disabled={busy || !input.trim()}
              className="bg-black text-white px-4 py-2 rounded-lg text-sm hover:bg-gray-800 disabled:opacity-50"
            >
              Send
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
