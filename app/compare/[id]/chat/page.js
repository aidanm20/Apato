'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import StepNav from '@/components/StepNav';
import Chip from '@/components/Chip';
import RLButton from '@/components/RLButton';
import RaeSays from '@/components/RaeSays';
import ProgressBar from '@/components/ProgressBar';
import Blob from '@/components/Blob';
import IconBadge from '@/components/IconBadge';
import { furthestStepIndex } from '@/lib/steps';

// The fixed wizard: a handful of the questions almost everyone needs to
// answer, each as its own full-screen graphic page. Anything left unresolved
// after this falls into the open AI conversation below, which asks only
// property-specific follow-ups.
const WIZARD_QUESTIONS = [
  {
    id: 'budget',
    icon: 'dollar',
    color: 'zest',
    rae: 'Got it — let’s talk money first.',
    title: 'What’s your max rent?',
    subtitle: 'Include utilities if you can.',
    type: 'choice',
    options: ['Under $2,500', '$2,500–$3,200', '$3,200–$4,000'],
    placeholder: 'Type your budget',
    toMessage: (v) => `My max rent is ${v}.`,
  },
  {
    id: 'commute',
    icon: 'transit',
    color: 'signal',
    rae: 'Next: where do you actually need to be?',
    title: 'Where’s your commute to?',
    subtitle: 'An address, neighborhood, or landmark works.',
    type: 'text',
    placeholder: 'e.g. Grand Central, or your office address',
    toMessage: (v) => `My commute destination is ${v}.`,
  },
  {
    id: 'must_haves',
    icon: 'home',
    color: 'iris',
    rae: 'What can’t you live without?',
    title: 'Any must-haves?',
    subtitle: 'Pick as many as apply.',
    type: 'multi',
    options: [
      'In-unit laundry',
      'Parking',
      'Pet-friendly',
      'Dishwasher',
      'Elevator',
      'Outdoor space',
      'Central A/C',
      'Doorman / secure entry',
      'Gym or fitness room',
      'Storage unit',
      'Natural light / big windows',
      'Home office space',
    ],
    toMessage: (list) => `Must-haves: ${list.join(', ')}.`,
  },
  {
    id: 'dealbreakers',
    icon: 'moon',
    color: 'coral',
    rae: 'Almost there — anything that’s an instant no?',
    title: 'Any dealbreakers?',
    subtitle: 'Pick as many as apply, or skip if nothing comes to mind.',
    type: 'multi',
    options: [
      'Walk-up (no elevator)',
      'No A/C',
      'Loud street noise',
      'Below-grade / basement unit',
      'Shared laundry only',
      'No natural light',
      'Far from public transit',
      'Poor cell / wifi signal',
      'No outdoor space',
    ],
    toMessage: (list) => `Dealbreakers: ${list.join(', ')}.`,
  },
];

export default function ChatPage() {
  const { id } = useParams();
  const router = useRouter();
  const [messages, setMessages] = useState([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [status, setStatus] = useState('draft');
  const [wizardStep, setWizardStep] = useState(0);
  const [wizardDone, setWizardDone] = useState(false);
  const [answers, setAnswers] = useState({});
  const [textDraft, setTextDraft] = useState('');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [skipBusy, setSkipBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const startedRef = useRef(false);
  const scrollContainerRef = useRef(null);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    fetch(`/api/comparisons/${id}/chat`)
      .then((r) => r.json())
      .then((data) => {
        setStatus(data.status ?? 'draft');
        if (data.history?.length) {
          setMessages(data.history);
          setWizardDone(true);
        }
        setHistoryLoaded(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    // Scroll the message list itself, not the page — scrollIntoView() can
    // walk up to the document and scroll the sticky site header out of view.
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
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

  function recordAnswer(questionId, value) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  }

  function goToNextWizardStep() {
    setTextDraft('');
    if (wizardStep + 1 < WIZARD_QUESTIONS.length) {
      setWizardStep((s) => s + 1);
    } else {
      finishWizard();
    }
  }

  function handleWizardSkipQuestion() {
    goToNextWizardStep();
  }

  function finishWizard() {
    setWizardDone(true);
    const text = WIZARD_QUESTIONS
      .map((q) => {
        const v = answers[q.id];
        if (!v || (Array.isArray(v) && v.length === 0)) return null;
        return q.toMessage(v);
      })
      .filter(Boolean)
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

  if (!historyLoaded) {
    return <main className="min-h-screen px-6 py-10 max-w-2xl lg:max-w-3xl xl:max-w-4xl mx-auto text-sm text-ink/60">Loading...</main>;
  }

  if (!wizardDone) {
    return (
      <WizardStep
        id={id}
        status={status}
        step={wizardStep}
        answers={answers}
        textDraft={textDraft}
        setTextDraft={setTextDraft}
        onAnswer={recordAnswer}
        onNext={goToNextWizardStep}
        onSkipQuestion={handleWizardSkipQuestion}
        onSkipAll={handleSkip}
        skipBusy={skipBusy}
        goBack={() => setWizardStep((s) => Math.max(0, s - 1))}
        error={error}
      />
    );
  }

  return (
    <main className="relative flex-1 min-h-0 overflow-hidden">
      <Blob top="8%" left="88%" color="signal" size={280} opacity={0.35} />
      <Blob top="90%" left="10%" color="coral" size={240} shape={1} opacity={0.3} />
      <Blob top="20%" left="6%" color="zest" size={180} shape={1} opacity={0.22} />
      <Blob top="65%" left="80%" color="iris" size={200} opacity={0.25} />
      <div className="relative px-6 py-8 max-w-2xl lg:max-w-3xl xl:max-w-4xl mx-auto flex flex-col h-full">
      <StepNav comparisonId={id} currentIndex={1} furthestIndex={furthestStepIndex(status)} />
      <h1 className="font-display font-extrabold text-xl mb-1">Anything else we should know?</h1>
      <p className="text-sm text-ink/60 mb-4">
        We only ask what could actually change your decision.
      </p>

      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto space-y-3 pb-4">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed border-2 border-ink ${
                m.role === 'user'
                  ? 'bg-iris text-white rounded-br-sm'
                  : 'bg-cream-raised text-ink rounded-bl-sm'
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex justify-start">
            <div className="bg-cream-raised border-2 border-ink rounded-2xl rounded-bl-sm px-3.5 py-2.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-ink/40 animate-pulse [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-ink/40 animate-pulse [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-ink/40 animate-pulse" />
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="text-sm text-ink bg-coral/15 border-2 border-coral rounded-xl px-3 py-2 mb-2">{error}</p>
      )}

      {done ? (
        <RLButton onClick={() => router.push(`/compare/${id}/profile`)}>
          Review What We Understood
        </RLButton>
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
              className="flex-1 border-2 border-ink bg-cream-raised rounded-full px-4 py-2 text-sm focus:outline-none focus:border-signal"
              placeholder="Type your answer..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              disabled={busy}
            />
            <RLButton onClick={handleSend} disabled={busy || !input.trim()}>Send</RLButton>
          </div>
          <button
            onClick={handleSkip}
            disabled={skipBusy}
            className="text-xs text-ink/50 hover:underline disabled:opacity-50"
          >
            Skip — fill in the profile myself
          </button>
        </div>
      )}
      </div>
    </main>
  );
}

function WizardStep({
  id,
  status,
  step,
  answers,
  textDraft,
  setTextDraft,
  onAnswer,
  onNext,
  onSkipQuestion,
  onSkipAll,
  skipBusy,
  goBack,
  error,
}) {
  const q = WIZARD_QUESTIONS[step];
  const current = answers[q.id];
  const isMulti = q.type === 'multi';
  const isChoice = q.type === 'choice';
  const isText = q.type === 'text';

  function toggleMulti(opt) {
    const list = Array.isArray(current) ? current : [];
    const next = list.includes(opt) ? list.filter((o) => o !== opt) : [...list, opt];
    onAnswer(q.id, next);
  }

  function chooseSingle(opt) {
    onAnswer(q.id, opt);
    onNext();
  }

  function submitText() {
    const v = textDraft.trim();
    if (!v) return;
    onAnswer(q.id, v);
    onNext();
  }

  function handleNext() {
    if (isText) return submitText();
    if (isChoice && !current && textDraft.trim()) return chooseSingle(textDraft.trim());
    return onNext();
  }

  const canAdvance = isMulti
    ? true
    : isText
    ? textDraft.trim().length > 0
    : isChoice
    ? !!current || textDraft.trim().length > 0
    : !!current;

  return (
    <main className="relative min-h-screen px-6 py-8 overflow-hidden flex flex-col">
      <Blob top="8%" left="86%" color={q.color === 'zest' ? 'iris' : 'zest'} size={320} opacity={0.5} />
      <Blob top="90%" left="10%" color={q.color} size={280} shape={1} opacity={0.45} />
      <Blob top="22%" left="6%" color={q.color === 'signal' ? 'coral' : 'signal'} size={190} shape={1} opacity={0.28} />
      <Blob top="65%" left="78%" color={q.color === 'coral' ? 'zest' : 'coral'} size={210} opacity={0.25} />

      <StepNav comparisonId={id} currentIndex={1} furthestIndex={furthestStepIndex(status)} />

      <div className="relative flex-1 flex flex-col items-center justify-center text-center max-w-lg mx-auto w-full">
        <ProgressBar current={step + 1} total={WIZARD_QUESTIONS.length} />

        <div className="mt-6 mb-2 inline-block text-left">
          <RaeSays>{q.rae}</RaeSays>
        </div>

        <IconBadge icon={q.icon} color={q.color} size={40} />
        <h1 className="font-display font-extrabold text-3xl mt-3 mb-1">
          <span className="rl-underline">{q.title}</span>
        </h1>
        {q.subtitle && <p className="text-ink/60 text-sm mb-6">{q.subtitle}</p>}

        <div className="w-full flex flex-col items-center gap-3">
          {(isChoice || isMulti) && (
            <div className="flex flex-wrap justify-center gap-2 mb-1">
              {q.options.map((opt) => (
                <Chip
                  key={opt}
                  label={opt}
                  selected={isMulti ? (current ?? []).includes(opt) : current === opt}
                  onClick={() => (isMulti ? toggleMulti(opt) : chooseSingle(opt))}
                />
              ))}
              {isMulti &&
                (current ?? [])
                  .filter((v) => !q.options.includes(v))
                  .map((v) => (
                    <Chip key={v} label={v} selected onClick={() => toggleMulti(v)} />
                  ))}
            </div>
          )}

          {isMulti && (
            <div className="flex gap-2 w-full">
              <input
                className="flex-1 border-2 border-ink bg-cream-raised rounded-full px-4 py-2 text-sm focus:outline-none focus:border-signal"
                placeholder="Other (type your own)"
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && textDraft.trim()) {
                    toggleMulti(textDraft.trim());
                    setTextDraft('');
                  }
                }}
              />
              <RLButton
                variant="secondary"
                onClick={() => {
                  if (textDraft.trim()) {
                    toggleMulti(textDraft.trim());
                    setTextDraft('');
                  }
                }}
                disabled={!textDraft.trim()}
              >
                Add
              </RLButton>
            </div>
          )}

          {isChoice && (
            <input
              className="w-full border-2 border-ink bg-cream-raised rounded-full px-4 py-2.5 text-sm text-center focus:outline-none focus:border-signal"
              placeholder={q.placeholder}
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && textDraft.trim()) chooseSingle(textDraft.trim());
              }}
            />
          )}

          {isText && (
            <input
              className="w-full border-2 border-ink bg-cream-raised rounded-full px-4 py-2.5 text-sm text-center focus:outline-none focus:border-signal"
              placeholder={q.placeholder}
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitText()}
              autoFocus
            />
          )}

          {error && (
            <p className="text-sm text-ink bg-coral/15 border-2 border-coral rounded-xl px-3 py-2">{error}</p>
          )}

          <RLButton
            size="lg"
            className="mt-2"
            onClick={handleNext}
            disabled={!canAdvance}
          >
            Next &rarr;
          </RLButton>

          <div className="flex items-center gap-4 mt-1">
            {step > 0 && (
              <button onClick={goBack} className="text-sm font-semibold text-ink/60 hover:underline">
                &larr; Back
              </button>
            )}
            <button onClick={onSkipQuestion} className="text-sm text-ink/50 hover:underline">
              Skip this question
            </button>
          </div>

          <button
            onClick={onSkipAll}
            disabled={skipBusy}
            className="text-xs text-ink/40 hover:underline disabled:opacity-50 mt-4"
          >
            Skip — fill in the profile myself
          </button>
        </div>
      </div>
    </main>
  );
}
