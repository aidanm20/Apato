'use client';

import { useEffect, useRef, useState } from 'react';
import Rae from '@/components/Rae';
import RLButton from '@/components/RLButton';

export default function PriorityHelpDrawer({
  open,
  onClose,
  comparisonId,
  section,
  draft,
  thread,
  onThreadChange,
  onUseSuggestion,
  initialInput = '',
}) {
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const previousFocusRef = useRef(null);
  const [input, setInput] = useState(initialInput);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement;
    const timer = setTimeout(() => inputRef.current?.focus(), 0);
    function handleKey(event) {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusable = [...panelRef.current.querySelectorAll('button:not(:disabled), input:not(:disabled)')];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', handleKey);
      previousFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  async function send() {
    const message = input.trim();
    if (!message || busy) return;
    const nextThread = [...thread, { role: 'user', content: message, section }];
    onThreadChange(nextThread);
    setInput('');
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/comparisons/${comparisonId}/priority-help`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section, draft, thread: nextThread }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Rae could not answer that right now.');
      onThreadChange([...nextThread, { role: 'assistant', content: result.reply, suggestion: result.suggestion, section }]);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" role="presentation">
      <button type="button" aria-label="Close Ask Rae" className="absolute inset-0 bg-ink/35" onClick={onClose} />
      <aside ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="priority-help-title" className="absolute inset-x-0 bottom-0 max-h-[82vh] rounded-t-3xl border-2 border-b-0 border-ink bg-white p-5 shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[28rem] md:rounded-none md:rounded-l-3xl md:border-b-2">
        <div className="flex items-start justify-between gap-3 border-b-2 border-ink/10 pb-4">
          <div className="flex items-center gap-3">
            <Rae size={52} expression="default" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-ink/45">Rae</p>
              <h2 id="priority-help-title" className="font-display text-xl font-extrabold">Ask about this choice</h2>
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink font-bold" aria-label="Close">×</button>
        </div>

        <div className="my-4 max-h-[48vh] space-y-3 overflow-y-auto pr-1 md:max-h-[calc(100vh-15rem)]">
          {thread.length === 0 && <p className="text-sm text-ink/55">Tell me what feels unclear. I&rsquo;ll keep the answer tied to this comparison.</p>}
          {thread.map((message, index) => (
            <div key={`${message.role}-${index}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[88%] rounded-2xl border-2 border-ink px-3.5 py-2.5 text-sm ${message.role === 'user' ? 'rounded-br-sm bg-iris text-white' : 'rounded-bl-sm bg-cream-raised'}`}>
                <p>{message.content}</p>
                {message.suggestion && (
                  <button type="button" onClick={() => onUseSuggestion(message.suggestion)} className="mt-3 rounded-full border-2 border-ink bg-zest px-3 py-1.5 text-xs font-bold text-ink">
                    Use suggestion: {message.suggestion.label}
                  </button>
                )}
              </div>
            </div>
          ))}
          {busy && <p className="text-sm font-semibold text-ink/45">Rae is thinking…</p>}
        </div>

        {error && <p role="alert" className="mb-2 text-sm font-semibold text-coral">{error}</p>}
        <div className="flex gap-2">
          <input ref={inputRef} value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && send()} placeholder="What are you unsure about?" className="min-w-0 flex-1 rounded-full border-2 border-ink px-4 py-2 text-sm focus:outline-none focus:border-signal" />
          <RLButton onClick={send} disabled={busy || !input.trim()}>Send</RLButton>
        </div>
      </aside>
    </div>
  );
}
