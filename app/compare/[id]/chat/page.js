'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import StepNav from '@/components/StepNav';
import Chip from '@/components/Chip';
import RLButton from '@/components/RLButton';
import RaeSays from '@/components/RaeSays';
import ProgressBar from '@/components/ProgressBar';
import Blob from '@/components/Blob';
import IconBadge from '@/components/IconBadge';
import PrioritySummary from '@/components/PrioritySummary';
import { furthestStepIndex } from '@/lib/steps';
import { profileHasDecisionInputs } from '@/lib/wizardProfile';

// The fixed wizard: a handful of the questions almost everyone needs to
// answer, each as its own full-screen graphic page, before Rae takes over
// with the adaptive, property-specific follow-ups. These answers are saved
// directly into the Live Profile; they are not rendered as a synthetic chat
// message. Rae then runs the comparison analysis and opens the conversation.
const WIZARD_QUESTIONS = [
  {
    id: 'budget',
    icon: 'dollar',
    color: 'zest',
    rae: 'Let’s talk monthly costs.',
    title: 'What’s your monthly housing budget?',
    subtitle: 'Quick heads-up: housing costs more than rent. Think utilities, parking, pet fees, and insurance too.',
    type: 'budget',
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
  },
];

export default function ChatPage() {
  const { id } = useParams();
  const router = useRouter();
  const [history, setHistory] = useState([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [question, setQuestion] = useState(null);
  const [status, setStatus] = useState('draft');
  const [wizardStep, setWizardStep] = useState(0);
  const [wizardDone, setWizardDone] = useState(false);
  const [answers, setAnswers] = useState({});
  const [textDraft, setTextDraft] = useState('');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);
  const [profileUpdated, setProfileUpdated] = useState(false);
  const [readyForResults, setReadyForResults] = useState(false);
  const initializedRef = useRef(false);
  const lastMessageRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const optimisticIdRef = useRef(0);

  const handleResponse = useCallback((data) => {
    if (data.profile) {
      setProfile(data.profile);
      if (data.acknowledgement) {
        setProfileUpdated(true);
        window.setTimeout(() => setProfileUpdated(false), 1200);
      }
    }
    setReadyForResults(Boolean(data.ready_for_results));

    // Rae drives the conversation, so every turn should leave a visible line
    // from her — an acknowledgement of what you said, her next question, or
    // (failing either of those) a plain confirmation that she's on it.
    const willNavigateAway = (data.next_action === 'show_results' && data.auto_navigate)
      || data.next_action === 'request_listing_confirmation';
    const speaksThisTurn = data.next_action === 'ask_question' || data.next_action === 'show_results';

    const additions = [];
    if (data.acknowledgement) additions.push({ role: 'assistant', content: data.acknowledgement });
    const responseMessages = data.opening_messages?.length
      ? data.opening_messages
      : data.message
        ? [data.message]
        : [];
    if (speaksThisTurn) {
      for (const [index, message] of responseMessages.entries()) {
        if (message !== lastMessageRef.current) {
          additions.push({
            role: 'assistant',
            content: message,
            options: index === responseMessages.length - 1 ? data.options : null,
          });
          lastMessageRef.current = message;
        }
      }
    }
    if (!additions.length && !willNavigateAway) {
      additions.push({ role: 'assistant', content: 'Got it — updating the comparison.' });
    }
    if (additions.length) setHistory((current) => [...current, ...additions]);

    if (data.next_action === 'show_results' && data.auto_navigate) {
      router.push(`/compare/${id}/results`);
      return;
    }
    if (data.next_action === 'request_listing_confirmation') {
      router.push(`/compare/new?mode=compare&caseId=${id}`);
      return;
    }
    setQuestion(data.next_action === 'ask_question' ? data : data.current_question ?? null);
  }, [id, router]);

  const send = useCallback(async (payload) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/comparisons/${id}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      handleResponse(data);
      return data;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setBusy(false);
    }
  }, [handleResponse, id]);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    fetch(`/api/comparisons/${id}/chat`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setStatus(data.status ?? 'draft');
        setProfile(data.profile ?? null);
        const shouldInitialize = !data.history?.length
          && (profileHasDecisionInputs(data.profile) || data.bootstrap_profile_answers);
        if (data.history?.length) {
          setHistory(data.history);
          setWizardDone(true);
        } else if (shouldInitialize) {
          setWizardDone(true);
        }
        if (data.current_question) {
          setQuestion(data.current_question);
          lastMessageRef.current = data.current_question.message ?? null;
        }
        setHistoryLoaded(true);
        if (shouldInitialize) {
          send({
            initialize: true,
            ...(data.bootstrap_profile_answers ? { profileAnswers: data.bootstrap_profile_answers } : {}),
          });
        }
      })
      .catch((err) => {
        setError(err.message);
        setHistoryLoaded(true);
      });
  }, [id, send]);

  useEffect(() => {
    // Scroll the transcript itself, not the page — scrollIntoView() can walk
    // up to the document and scroll the sticky site header out of view.
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
  }, [history]);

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
    send({ profileAnswers: answers, initialize: true });
  }

  async function choose(option) {
    if (busy) return;
    optimisticIdRef.current += 1;
    const optimisticId = `choice-${optimisticIdRef.current}-${option.id}`;
    setHistory((current) => [...current, { role: 'user', content: option.label, optimisticId }]);
    const result = await send({ choiceId: option.id });
    if (!result) {
      setHistory((current) => current.filter((message) => message.optimisticId !== optimisticId));
    }
  }

  async function submitFreeText() {
    const message = input.trim();
    if (!message || busy) return;
    setInput('');
    optimisticIdRef.current += 1;
    const optimisticId = `text-${optimisticIdRef.current}`;
    setHistory((current) => [...current, { role: 'user', content: message, optimisticId }]);
    const result = await send({ message });
    if (!result) {
      setHistory((current) => current.filter((item) => item.optimisticId !== optimisticId));
    }
  }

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
        goBack={() => setWizardStep((s) => Math.max(0, s - 1))}
        error={error}
      />
    );
  }

  return (
    <main className="relative flex-1 min-h-0 overflow-hidden">
      <Blob top="8%" left="88%" color="signal" size={300} opacity={0.42} />
      <Blob top="90%" left="10%" color="coral" size={260} shape={1} opacity={0.38} />
      <Blob top="20%" left="6%" color="zest" size={190} shape={2} opacity={0.24} />
      <Blob top="65%" left="80%" color="iris" size={200} shape={3} opacity={0.22} />
      <div className="relative px-6 py-8 max-w-2xl lg:max-w-3xl xl:max-w-4xl mx-auto flex flex-col h-full">
        <StepNav comparisonId={id} currentIndex={1} furthestIndex={furthestStepIndex(status)} />

        <div className="text-center mb-4">
          <h1 className="font-display font-extrabold text-2xl mb-1">Rae is comparing your options</h1>
          <p className="text-sm text-ink/60">She’s reviewed your listings and priorities, and only asks when your judgment adds value.</p>
        </div>

        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto space-y-3 pb-4">
          {history.map((message, i) => (
            <div key={i} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed border-2 border-ink ${
                  message.role === 'user'
                    ? 'bg-iris text-white rounded-br-sm'
                    : 'bg-cream-raised text-ink rounded-bl-sm'
                }`}
              >
                {message.content}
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

        {question?.options?.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {question.options.map((option) => <Chip key={option.id} label={option.label} onClick={() => choose(option)} disabled={busy} />)}
          </div>
        )}

        <div className="flex gap-2 mb-2">
          <input
            className="flex-1 border-2 border-ink bg-cream-raised rounded-full px-4 py-2 text-sm focus:outline-none focus:border-signal"
            placeholder={question ? 'Answer in your own words…' : 'Update a priority or add context…'}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && submitFreeText()}
            disabled={busy}
          />
          <RLButton onClick={submitFreeText} disabled={busy || !input.trim()}>Send</RLButton>
        </div>

        {error && <p className="text-sm text-coral font-semibold mb-2">{error}</p>}

        <div className="text-center">
          <button type="button" onClick={() => send({ seeResults: true })} disabled={busy} className="text-sm font-semibold text-ink/60 hover:underline disabled:opacity-40">
            {readyForResults ? 'View results' : 'See results now'}
          </button>

          <PrioritySummary profile={profile} updated={profileUpdated} />

          {history.some((message) => message.role === 'user') && (
            <p className="text-xs text-ink/40 mt-4">{history.filter((message) => message.role === 'user').length} input(s) used in this comparison</p>
          )}
        </div>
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
  goBack,
  error,
}) {
  const q = WIZARD_QUESTIONS[step];
  const current = answers[q.id];
  const isMulti = q.type === 'multi';
  const isText = q.type === 'text';
  const isBudget = q.type === 'budget';
  const budgetAmount = Number(current?.amount ?? 3000);

  function toggleMulti(opt) {
    const list = Array.isArray(current) ? current : [];
    const next = list.includes(opt) ? list.filter((o) => o !== opt) : [...list, opt];
    onAnswer(q.id, next);
  }

  function submitText() {
    const v = textDraft.trim();
    if (!v) return;
    onAnswer(q.id, v);
    onNext();
  }

  function handleNext() {
    if (isText) return submitText();
    if (isBudget) {
      onAnswer(q.id, { amount: budgetAmount, context: textDraft.trim() });
    }
    return onNext();
  }

  const canAdvance = isMulti
    ? true
    : isText
    ? textDraft.trim().length > 0
    : isBudget
    ? budgetAmount > 0
    : !!current;

  return (
    <main className="relative min-h-screen px-6 py-8 overflow-hidden flex flex-col">
      <Blob top="8%" left="88%" color={q.color === 'zest' ? 'iris' : 'zest'} size={320} opacity={0.55} />
      <Blob top="90%" left="10%" color={q.color} size={280} shape={1} opacity={0.5} />

      <StepNav comparisonId={id} currentIndex={1} furthestIndex={furthestStepIndex(status)} />

      <div className="relative flex-1 flex flex-col items-center justify-center text-center max-w-lg mx-auto w-full">
        <ProgressBar current={step + 1} total={WIZARD_QUESTIONS.length} />

        <div className="mt-6 mb-2 inline-block text-left">
          <RaeSays>{q.rae}</RaeSays>
        </div>

        <IconBadge icon={q.icon} color={q.color} size={40} />
        <h1 className="font-display font-extrabold text-3xl mt-3 mb-3">
          <span className="rl-underline">{q.title}</span>
        </h1>
        {q.subtitle && <p className="text-ink/60 text-sm mb-6">{q.subtitle}</p>}

        <div className="w-full flex flex-col items-center gap-3">
          {isMulti && (
            <div className="flex flex-wrap justify-center gap-2 mb-1">
              {q.options.map((opt) => (
                <Chip
                  key={opt}
                  label={opt}
                  selected={isMulti ? (current ?? []).includes(opt) : current === opt}
                  onClick={() => toggleMulti(opt)}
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

          {isBudget && (
            <div className="w-full rounded-2xl border-2 border-ink bg-cream-raised p-5 text-left shadow-[var(--shadow-sticker)]">
              <output className="block text-center font-display font-extrabold text-3xl mb-4">
                ${budgetAmount.toLocaleString('en-US')}<span className="text-base text-ink/55"> / month</span>
              </output>
              <input
                type="range"
                min="1000"
                max="8000"
                step="100"
                value={budgetAmount}
                aria-label="Total monthly housing budget"
                aria-valuetext={`$${budgetAmount.toLocaleString('en-US')} per month`}
                className="rl-budget-range w-full"
                style={{ '--range-progress': `${((budgetAmount - 1000) / 7000) * 100}%` }}
                onChange={(event) => onAnswer(q.id, {
                  ...(current && typeof current === 'object' ? current : {}),
                  amount: Number(event.target.value),
                })}
              />
              <div className="flex justify-between text-xs font-semibold text-ink/45 mt-1 mb-5">
                <span>$1,000</span>
                <span>$8,000+</span>
              </div>
              <label className="block text-sm font-bold mb-2" htmlFor="budget-context">
                Add context for Rae <span className="font-normal text-ink/50">(optional)</span>
              </label>
              <textarea
                id="budget-context"
                rows={2}
                className="w-full resize-none border-2 border-ink rounded-xl px-3.5 py-3 text-sm focus:outline-none focus:border-signal"
                placeholder={'e.g. “I make $7k/month—what’s safe?”\n“I can stretch for a short commute.”'}
                value={textDraft}
                onChange={(event) => setTextDraft(event.target.value)}
              />
            </div>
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

        </div>
      </div>
    </main>
  );
}
