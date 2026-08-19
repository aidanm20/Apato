'use client';

import { useState } from 'react';

// Per-property question row and add-question affordance. Rendered by
// OpenQuestions, the page-level "before applying, confirm" section, grouped
// by property.

function IconButton({ label, onClick, disabled, tone = 'ink', children }) {
  const toneClass = tone === 'coral'
    ? 'hover:border-coral hover:bg-coral/10 hover:text-coral'
    : 'hover:border-ink hover:bg-cream hover:text-ink';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-ink/25 text-ink/55 transition-colors disabled:opacity-40 ${toneClass}`}
    >
      {children}
    </button>
  );
}

function CopyIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12.5l5 5L20 6" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M8 7l.6 12a1 1 0 0 0 1 .95h4.8a1 1 0 0 0 1-.95L16 7" />
    </svg>
  );
}

export function QuestionRow({ comparisonId, question, title, onAnswered, onDeleted }) {
  const [answering, setAnswering] = useState(false);
  const [answerText, setAnswerText] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(question.question_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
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

  async function handleDelete() {
    setDeleting(true);
    const res = await fetch(`/api/comparisons/${comparisonId}/questions/${question.id}`, { method: 'DELETE' });
    setDeleting(false);
    if (res.ok) {
      (onDeleted ?? onAnswered)();
    }
  }

  if (confirmingDelete) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-coral/40 bg-coral/5 px-3 py-2.5 text-sm">
        <p className="text-ink/70">Remove this question?</p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="rounded-full border-2 border-coral bg-coral text-cream-raised font-bold text-xs px-3 py-1 hover:opacity-90 disabled:opacity-50"
          >
            {deleting ? 'Removing...' : 'Remove'}
          </button>
          <button
            type="button"
            onClick={() => setConfirmingDelete(false)}
            className="rounded-full border-2 border-ink/25 text-xs font-bold px-3 py-1 text-ink/60 hover:border-ink hover:text-ink"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  if (question.status === 'answered') {
    return (
      <div className="group flex items-start justify-between gap-2 text-sm py-2.5 border-b-2 border-ink/15 last:border-b-0">
        <div className="min-w-0">
          <p className="text-ink/60 line-through">{question.question_text}</p>
          <p className="text-moss text-xs font-semibold mt-0.5">Answer: {question.answer_text}</p>
        </div>
        <IconButton label="Remove question" tone="coral" onClick={() => setConfirmingDelete(true)}>
          <TrashIcon />
        </IconButton>
      </div>
    );
  }

  return (
    <div className="text-sm py-3 border-b-2 border-ink/15 last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {title && <p className="text-[11px] font-bold uppercase tracking-wide text-ink/50 mb-0.5">{title}</p>}
          <p>{question.question_text}</p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <IconButton label={copied ? 'Copied!' : 'Copy question'} onClick={handleCopy}>
            {copied ? <CheckIcon /> : <CopyIcon />}
          </IconButton>
          <IconButton label="Remove question" tone="coral" onClick={() => setConfirmingDelete(true)}>
            <TrashIcon />
          </IconButton>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setAnswering((a) => !a)}
        className="mt-2 rounded-full border-2 border-ink/25 px-3 py-1 text-xs font-bold text-ink/65 hover:border-ink hover:bg-cream hover:text-ink"
      >
        {answering ? 'Cancel' : 'I got an answer'}
      </button>
      {answering && (
        <div className="mt-2 flex gap-2">
          <input
            className="flex-1 border-2 border-ink bg-cream-raised rounded-full px-3 py-1 text-xs focus:outline-none focus:border-signal"
            placeholder="What did the landlord/broker say?"
            value={answerText}
            onChange={(e) => setAnswerText(e.target.value)}
            autoFocus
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
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full border-2 border-dashed border-signal/50 px-3 py-1.5 text-xs font-bold text-signal hover:border-signal hover:bg-signal/5"
      >
        + Add your own question
      </button>
    );
  }

  return (
    <div className="flex w-full gap-2">
      <input
        className="flex-1 border-2 border-ink bg-cream-raised rounded-full px-3 py-1 text-xs focus:outline-none focus:border-signal"
        placeholder="Your question"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
      />
      <button onClick={handleAdd} disabled={busy} className="bg-zest text-ink border-2 border-ink font-bold text-xs px-3 py-1 rounded-full hover:opacity-90 disabled:opacity-50">
        {busy ? 'Adding...' : 'Add'}
      </button>
      <button onClick={() => setOpen(false)} className="rounded-full border-2 border-ink/25 text-xs font-bold px-3 py-1 text-ink/60 hover:border-ink hover:text-ink">
        Cancel
      </button>
    </div>
  );
}
