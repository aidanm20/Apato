'use client';

import { useState } from 'react';

function QuestionRow({ comparisonId, property, question, onAnswered }) {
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
      <div className="text-sm py-2 border-b last:border-b-0">
        <p className="text-gray-500 line-through">{question.question_text}</p>
        <p className="text-green-700 text-xs mt-0.5">Answer: {question.answer_text}</p>
      </div>
    );
  }

  return (
    <div className="text-sm py-2 border-b last:border-b-0">
      <div className="flex items-start justify-between gap-2">
        <p>{question.question_text}</p>
        <div className="flex gap-2 flex-shrink-0">
          <button onClick={handleCopy} className="text-xs text-gray-500 hover:underline">Copy</button>
          <button onClick={() => setAnswering((a) => !a)} className="text-xs text-gray-500 hover:underline">
            {answering ? 'Cancel' : 'Answer'}
          </button>
        </div>
      </div>
      {answering && (
        <div className="mt-2 flex gap-2">
          <input
            className="flex-1 border border-gray-300 rounded px-2 py-1 text-xs"
            placeholder="What did the landlord/broker say?"
            value={answerText}
            onChange={(e) => setAnswerText(e.target.value)}
          />
          <button
            onClick={handleSubmitAnswer}
            disabled={busy}
            className="bg-black text-white text-xs px-3 py-1 rounded hover:bg-gray-800 disabled:opacity-50"
          >
            {busy ? 'Saving...' : 'Save'}
          </button>
        </div>
      )}
    </div>
  );
}

function AddQuestion({ comparisonId, propertyId, onAdded }) {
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
      <button onClick={() => setOpen(true)} className="text-xs text-gray-500 hover:underline mt-2">
        + Add your own question
      </button>
    );
  }

  return (
    <div className="mt-2 flex gap-2">
      <input
        className="flex-1 border border-gray-300 rounded px-2 py-1 text-xs"
        placeholder="Your question"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button onClick={handleAdd} disabled={busy} className="bg-black text-white text-xs px-3 py-1 rounded hover:bg-gray-800 disabled:opacity-50">
        Add
      </button>
    </div>
  );
}

export default function QuestionsPanel({ comparisonId, properties, questionsByPropertyId, onRecalculated }) {
  return (
    <section>
      <h2 className="text-lg font-semibold mb-1">Questions &amp; Unknown Information</h2>
      <p className="text-sm text-gray-500 mb-4">
        Confirm these before applying. Answering updates costs, scores, and ranking automatically.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {properties.map((property) => {
          const questions = (questionsByPropertyId[property.id] ?? []).slice(0, 8);
          return (
            <div key={property.id} className="border rounded-xl p-4">
              <p className="font-semibold mb-2">Before applying to {property.address?.split(',')[0] ?? 'this property'}</p>
              {questions.length === 0 && <p className="text-sm text-gray-500">No open questions.</p>}
              {questions.map((q) => (
                <QuestionRow
                  key={q.id}
                  comparisonId={comparisonId}
                  property={property}
                  question={q}
                  onAnswered={onRecalculated}
                />
              ))}
              <AddQuestion comparisonId={comparisonId} propertyId={property.id} onAdded={onRecalculated} />
            </div>
          );
        })}
      </div>
    </section>
  );
}
