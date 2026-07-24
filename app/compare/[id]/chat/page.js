'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import StepNav from '@/components/StepNav';
import Chip from '@/components/Chip';
import { furthestStepIndex } from '@/lib/steps';

const PRE_CHAT_TAGS = [
  { id: 'pet', label: 'I have a pet', text: 'I have a pet.' },
  { id: 'parking', label: 'I need parking', text: 'I need parking.' },
  { id: 'budget', label: 'Budget is my top priority', text: 'Budget is my top priority.' },
  { id: 'commute', label: 'Commute time matters a lot', text: 'Commute time matters a lot to me.' },
  { id: 'roommates', label: "I'm moving with roommates or family", text: "I'm moving with roommates or family." },
  { id: 'quick', label: 'I want a quick decision', text: 'I want to keep this quick — please prioritize the essentials.' },
];

export default function ChatPage() {
  const { id } = useParams();
  const router = useRouter();
  const [messages, setMessages] = useState([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [status, setStatus] = useState('draft');
  const [selectedTags, setSelectedTags] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [skipBusy, setSkipBusy] = useState(false);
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
        setStatus(data.status ?? 'draft');
        if (data.history?.length) {
          setMessages(data.history);
        }
        setHistoryLoaded(true);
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
      setStatus('conversation');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function toggleTag(tagId) {
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((t) => t !== tagId) : [...prev, tagId]
    );
  }

  function handleStart() {
    const text = PRE_CHAT_TAGS.filter((t) => selectedTags.includes(t.id))
      .map((t) => t.text)
      .join(' ');
    sendTurn(text || null);
  }

  async function handleSkip() {
    setSkipBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/comparisons/${id}/chat/skip`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      router.push(`/compare/${id}/profile`);
    } catch (err) {
      setError(err.message);
      setSkipBusy(false);
    }
  }

  function handleSend() {
    if (!input.trim() || busy) return;
    const text = input.trim();
    setInput('');
    sendTurn(text);
  }

  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const showPreChat = historyLoaded && messages.length === 0;

  return (
    <main className="min-h-screen px-6 py-8 max-w-2xl mx-auto flex flex-col h-screen">
      <StepNav comparisonId={id} currentIndex={1} furthestIndex={furthestStepIndex(status)} />
      <h1 className="text-xl font-bold mb-1">A Few Quick Questions</h1>
      <p className="text-sm text-gray-500 mb-4">
        We only ask what could actually change your comparison.
      </p>

      {showPreChat ? (
        <div className="flex-1 flex flex-col justify-center">
          <p className="text-sm text-gray-600 mb-3">
            Anything here already true for you? Select what applies so we can skip asking about it.
          </p>
          <div className="flex flex-wrap gap-2 mb-6">
            {PRE_CHAT_TAGS.map((tag) => (
              <Chip
                key={tag.id}
                label={tag.label}
                selected={selectedTags.includes(tag.id)}
                onClick={() => toggleTag(tag.id)}
              />
            ))}
          </div>
          {error && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{error}</p>
          )}
          <div className="flex items-center gap-4">
            <button
              onClick={handleStart}
              disabled={busy}
              className="bg-green-700 text-white px-4 py-2 rounded-lg font-medium hover:bg-green-800 disabled:opacity-50"
            >
              Start Conversation
            </button>
            <button
              onClick={handleSkip}
              disabled={skipBusy}
              className="text-sm text-gray-600 hover:underline disabled:opacity-50"
            >
              Skip — fill in the profile myself
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto space-y-3 pb-4">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[80%] rounded-xl px-3.5 py-2 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-green-700 text-white rounded-br-sm'
                      : 'bg-gray-100 text-gray-800 rounded-bl-sm'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex justify-start">
                <div className="bg-gray-100 rounded-xl rounded-bl-sm px-3.5 py-2.5 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-pulse [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-pulse [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-pulse" />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {error && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-2">{error}</p>
          )}

          {done ? (
            <button
              onClick={() => router.push(`/compare/${id}/profile`)}
              className="bg-green-700 text-white px-4 py-2 rounded-lg font-medium hover:bg-green-800"
            >
              Review What We Understood
            </button>
          ) : (
            <div>
              {lastAssistant?.options?.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-2">
                  {lastAssistant.options.map((opt) => (
                    <Chip key={opt} label={opt} onClick={() => sendTurn(opt)} disabled={busy} />
                  ))}
                </div>
              )}
              <div className="flex gap-2 mb-2">
                <input
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700/40 focus:border-green-700"
                  placeholder="Type your answer..."
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  disabled={busy}
                />
                <button
                  onClick={handleSend}
                  disabled={busy || !input.trim()}
                  className="bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-green-800 disabled:opacity-50"
                >
                  Send
                </button>
              </div>
              <button
                onClick={handleSkip}
                disabled={skipBusy}
                className="text-xs text-gray-500 hover:underline disabled:opacity-50"
              >
                Skip — fill in the profile myself
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
