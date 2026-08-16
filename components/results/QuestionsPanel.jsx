'use client';

import { useState } from 'react';

// Per-property question row and add-question affordance. Rendered by
// OpenQuestions, the page-level "before applying, confirm" section, grouped
// by property.
export function QuestionRow({ comparisonId, question, title, onAnswered }) {
  const [answering, setAnswering] = useState(false);
  const [answerText, setAnswerText] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(question.question_text);
    } catch {
      // clipboard unavailable — no-op, not worth surfacing an error for this
    }
  }

  async function handleSubmitAnswer() {
    if (!answerText.trim()) return;
    setBusy(true);
    const res = await fetch(`/api/comparisons/${comparisonId}/questions/${question.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answerText }),
    });
    setBusy(false);
    if (res.ok) {
      setAnswering(false);
      setAnswerText('');
      onAnswered();
    }
  }

  if (question.status === 'answered') {
    return (
      <div className="text-sm py-2 border-b-2 border-ink/15 last:border-b-0">
        <p className="text-ink/60 line-through">{question.question_text}</p>
        <p className="text-moss text-xs font-semibold mt-0.5">Answer: {question.answer_text}</p>
      </div>
    );
  }

  return (
    <div className="text-sm py-2 border-b-2 border-ink/15 last:border-b-0">
      {title && <p className="text-[11px] font-bold uppercase tracking-wide text-ink/50 mb-0.5">{title}</p>}
      <div className="flex items-start justify-between gap-2">
        <p>{question.question_text}</p>
        <div className="flex gap-2 flex-shrink-0">
          <button onClick={handleCopy} className="text-xs font-semibold text-ink/60 hover:underline">Copy question</button>
          <button onClick={() => setAnswering((a) => !a)} className="text-xs font-semibold text-ink/60 hover:underline">
            {answering ? 'Cancel' : 'I got an answer'}
          </button>
        </div>
      </div>
      {answering && (
        <div className="mt-2 flex gap-2">
          <input
            className="flex-1 border-2 border-ink bg-cream-raised rounded-full px-3 py-1 text-xs focus:outline-none focus:border-signal"
            placeholder="What did the landlord/broker say?"
            value={answerText}
            onChange={(e) => setAnswerText(e.target.value)}
          />
          <button
            onClick={handleSubmitAnswer}
            disabled={busy}
            className="bg-zest text-ink border-2 border-ink font-bold text-xs px-3 py-1 rounded-full hover:opacity-90 disabled:opacity-50"
          >
            {busy ? 'Saving...' : 'Save'}
          </button>
        </div>
      )}
    </div>
  );
}

export function AddQuestion({ comparisonId, propertyId, onAdded }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleAdd() {
    if (!text.trim()) return;
    setBusy(true);
    const res = await fetch(`/api/comparisons/${comparisonId}/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId, questionText: text }),
    });
    setBusy(false);
    if (res.ok) {
      setText('');
      setOpen(false);
      onAdded();
    }
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="text-xs font-semibold text-ink/60 hover:underline mt-2">
        + Add your own question
      </button>
    );
  }

  return (
    <div className="mt-2 flex gap-2">
      <input
        className="flex-1 border-2 border-ink bg-cream-raised rounded-full px-3 py-1 text-xs focus:outline-none focus:border-signal"
        placeholder="Your question"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button onClick={handleAdd} disabled={busy} className="bg-zest text-ink border-2 border-ink font-bold text-xs px-3 py-1 rounded-full hover:opacity-90 disabled:opacity-50">
        Add
      </button>
    </div>
  );
}

