'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import StepNav from '@/components/StepNav';
import Chip from '@/components/Chip';
import RLButton from '@/components/RLButton';
import RaeSays from '@/components/RaeSays';
import Rae from '@/components/Rae';
import ProgressBar from '@/components/ProgressBar';
import Blob from '@/components/Blob';
import IconBadge from '@/components/IconBadge';
import PrioritySummary from '@/components/PrioritySummary';
import CommuteLocationInput from '@/components/CommuteLocationInput';
import { COMMUTE_MODES, COMMUTE_MODE_LABEL } from '@/lib/commuteModes';
import { furthestStepIndex } from '@/lib/steps';
import { answersFromProfile, profileHasDecisionInputs } from '@/lib/wizardProfile';
import { LIFESTYLE_OPTIONS } from '@/lib/lifestyleProfile';
import {
  HOME_AVOID_OPTIONS,
  HOME_PREFERENCE_BUCKETS,
  HOME_WANT_OPTIONS,
} from '@/lib/homePreferences';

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
    rae: 'Quick heads-up: rent loves bringing friends. Utilities, parking, pet fees, and insurance count too.',
    title: 'What’s your monthly housing budget?',
    type: 'budget',
  },
  {
    id: 'commute',
    icon: 'transit',
    color: 'signal',
    rae: 'Pick a New York City destination and tell me how you usually get there.',
    title: 'Where’s your commute to?',
    type: 'commute',
    placeholder: 'e.g. Grand Central, or your office address',
  },
  {
    id: 'pet',
    icon: 'heart',
    color: 'coral',
    rae: 'Any furry roommates coming along? This helps me check pet rules—and the fees hiding behind the treats.',
    title: 'Are you bringing a pet?',
    type: 'pet',
    options: [
      { id: 'none', label: 'No pet', hasPet: false },
      { id: 'cat', label: 'Cat', hasPet: true },
      { id: 'dog', label: 'Dog', hasPet: true },
      { id: 'other', label: 'Other / multiple pets', hasPet: true },
    ],
  },
  {
    id: 'parking',
    icon: 'transit',
    color: 'zest',
    rae: 'Parking can change both fit and the real monthly cost. Pick the least restrictive option that works for you.',
    title: 'Do you need parking?',
    type: 'parking',
    options: [
      { id: 'none', label: 'No parking needed', needsParking: false },
      { id: 'on_site_required', label: 'On-site required', needsParking: true },
      { id: 'nearby_paid_ok', label: 'Nearby paid is okay', needsParking: true },
      { id: 'street_ok', label: 'Street parking is okay', needsParking: true },
    ],
  },
  {
    id: 'home_avoid',
    answerKey: 'home_priorities',
    icon: 'home',
    color: 'coral',
    rae: 'Let’s rule out what would make daily life frustrating. Sort only what you care about; untouched tags are no big deal.',
    title: 'Anything you don’t want?',
    type: 'home_preferences',
    bucketIds: ['must_avoid', 'prefer_avoid'],
    optionGroup: 'avoid',
  },
  {
    id: 'home_wants',
    answerKey: 'home_priorities',
    icon: 'home',
    color: 'iris',
    rae: 'Now for the good stuff. Sort only the things that would genuinely make a place feel more like yours.',
    title: 'What should your next place get right?',
    type: 'home_preferences',
    bucketIds: ['nice_to_have', 'must_have'],
    optionGroup: 'want',
  },
  {
    id: 'lifestyle',
    icon: 'heart',
    color: 'coral',
    rae: 'Tell me a little about the life you want around your home. It’s optional.',
    title: 'What does your day-to-day look like?',
    type: 'lifestyle',
  },
];

function draftForWizardAnswer(question, answer) {
  if (!answer || typeof answer !== 'object') return '';
  if (question.type === 'budget') return String(answer.context ?? '');
  if (question.type === 'commute') return String(answer.address ?? '');
  if (question.type === 'pet') return String(answer.notes ?? '');
  return '';
}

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
  const editingPrioritiesRef = useRef(false);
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
    let animationStep = 0;
    if (data.acknowledgement) {
      additions.push({ role: 'assistant', content: data.acknowledgement, appearDelay: animationStep * 280 });
      animationStep += 1;
    }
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
            appearDelay: animationStep * 280,
          });
          animationStep += 1;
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
        const editingPriorities = new URLSearchParams(window.location.search).get('edit') === 'priorities';
        editingPrioritiesRef.current = editingPriorities;
        if (editingPriorities) {
          const restoredAnswers = answersFromProfile(data.profile ?? {});
          setAnswers(restoredAnswers);
          setWizardStep(0);
          setTextDraft(draftForWizardAnswer(WIZARD_QUESTIONS[0], restoredAnswers.budget));
        }
        const shouldInitialize = !data.history?.length
          && (profileHasDecisionInputs(data.profile) || data.bootstrap_profile_answers);
        if (editingPriorities) {
          setWizardDone(false);
        } else if (data.history?.length) {
          setHistory(data.history.map((message, index) => ({
            ...message,
            appearDelay: Math.min(index, 8) * 100,
          })));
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
    if (wizardStep + 1 < WIZARD_QUESTIONS.length) {
      const nextStep = wizardStep + 1;
      const nextQuestion = WIZARD_QUESTIONS[nextStep];
      setWizardStep(nextStep);
      setTextDraft(draftForWizardAnswer(nextQuestion, answers[nextQuestion.answerKey ?? nextQuestion.id]));
    } else {
      finishWizard();
    }
  }

  function goBackWizardStep() {
    if (wizardStep === 0) {
      router.push(`/compare/${id}/listings`);
      return;
    }
    const previousStep = Math.max(0, wizardStep - 1);
    setWizardStep(previousStep);
    const previousQuestion = WIZARD_QUESTIONS[previousStep];
    setTextDraft(draftForWizardAnswer(previousQuestion, answers[previousQuestion.answerKey ?? previousQuestion.id]));
  }

  function finishWizard() {
    if (editingPrioritiesRef.current) {
      send({ profileAnswers: answers, savePriorities: true });
      return;
    }
    setWizardDone(true);
    send({ profileAnswers: answers, initialize: true });
  }

  function editPriorityAnswers() {
    const restoredAnswers = answersFromProfile(profile ?? {});
    editingPrioritiesRef.current = true;
    setAnswers(restoredAnswers);
    setWizardStep(0);
    setTextDraft(draftForWizardAnswer(WIZARD_QUESTIONS[0], restoredAnswers.budget));
    setWizardDone(false);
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
    return (
      <main className="min-h-screen px-6 py-10 max-w-2xl lg:max-w-3xl xl:max-w-4xl mx-auto text-sm text-ink/60">
        <StepNav comparisonId={id} currentIndex={1} furthestIndex={furthestStepIndex(status)} />
        Loading...
      </main>
    );
  }

  if (!wizardDone) {
    return (
      <WizardStep
        key={wizardStep}
        id={id}
        status={status}
        step={wizardStep}
        answers={answers}
        textDraft={textDraft}
        setTextDraft={setTextDraft}
        onAnswer={recordAnswer}
        onNext={goToNextWizardStep}
        goBack={goBackWizardStep}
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
          <h1 className="font-display font-extrabold text-2xl mb-1">Chat with Rae</h1>
          <p className="text-sm text-ink/60">Rae’s reviewed your listings and priorities, and only asks when your judgment adds value.</p>
        </div>

        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto space-y-3 pb-4">
          {history.map((message, i) => (
            <div
              key={message.id ?? message.optimisticId ?? i}
              className={`flex items-end gap-2 rl-chat-message-in ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              style={{ animationDelay: `${message.appearDelay ?? 0}ms` }}
            >
              {message.role === 'assistant' && (
                <Rae size={38} expression="default" className="shrink-0 mb-0.5" />
              )}
              <div
                className={`${message.role === 'user' ? 'max-w-[80%]' : 'max-w-[75%]'} rounded-2xl px-3.5 py-2 text-sm leading-relaxed border-2 border-ink ${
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
            <div className="flex items-end gap-2 justify-start rl-chat-message-in">
              <Rae size={38} expression="thinking" className="shrink-0 mb-0.5" />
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

          <button
            type="button"
            onClick={editPriorityAnswers}
            disabled={busy}
            className="ml-4 text-sm font-semibold text-ink/60 hover:underline disabled:opacity-40"
          >
            Edit priority answers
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
  goBack,
  error,
}) {
  const q = WIZARD_QUESTIONS[step];
  const answerKey = q.answerKey ?? q.id;
  const current = answers[answerKey];
  const isMulti = q.type === 'multi';
  const isText = q.type === 'text';
  const isBudget = q.type === 'budget';
  const isCommute = q.type === 'commute';
  const isPet = q.type === 'pet';
  const isParking = q.type === 'parking';
  const isHomePriorities = q.type === 'home_preferences';
  const isLifestyle = q.type === 'lifestyle';
  const budgetAmount = Number(current?.amount ?? 3000);
  const [selectedPreferenceTag, setSelectedPreferenceTag] = useState(null);
  const homeOptions = q.optionGroup === 'avoid' ? HOME_AVOID_OPTIONS : HOME_WANT_OPTIONS;

  function toggleMulti(opt) {
    const list = Array.isArray(current) ? current : [];
    const next = list.includes(opt) ? list.filter((o) => o !== opt) : [...list, opt];
    onAnswer(q.id, next);
  }

  function submitText() {
    if (isCommute) {
      if (!current || typeof current !== 'object' || current.lat == null || current.lng == null) return;
      onNext();
      return;
    }
    const v = textDraft.trim();
    if (!v) return;
    onAnswer(q.id, v);
    onNext();
  }

  function handleNext() {
    if (isText) return submitText();
    if (isCommute) return submitText();
    if (isBudget) {
      onAnswer(q.id, { amount: budgetAmount, context: textDraft.trim() });
    }
    if (isPet) {
      onAnswer(q.id, {
        ...current,
        notes: current?.hasPet ? textDraft.trim() : '',
      });
    }
    return onNext();
  }

  function toggleObjectList(field, value, limit) {
    const list = Array.isArray(current?.[field]) ? current[field] : [];
    const next = list.includes(value)
      ? list.filter((item) => item !== value)
      : list.length < limit
        ? [...list, value]
        : list;
    onAnswer(answerKey, { ...(current ?? {}), [field]: next });
  }

  function assignHomePreference(label, bucket) {
    const ratings = { ...(current?.ratings ?? {}) };
    if (bucket) ratings[label] = bucket;
    else delete ratings[label];
    onAnswer(answerKey, { ratings });
    setSelectedPreferenceTag(null);
  }

  function preferenceTag(option) {
    return (
      <Chip
        key={option.label}
        label={`${option.icon} ${option.label}`}
        size="xs"
        selected={selectedPreferenceTag === option.label}
        draggable
        aria-label={`${option.label}. Drag it to a preference group, or select it and then choose a group.`}
        onDragStart={(event) => {
          event.dataTransfer.setData('text/plain', option.label);
          event.dataTransfer.effectAllowed = 'move';
        }}
        onClick={() => setSelectedPreferenceTag((selected) => selected === option.label ? null : option.label)}
        className="cursor-grab active:cursor-grabbing"
      />
    );
  }

  const canAdvance = isMulti
    ? true
    : isCommute
    ? Boolean(current && typeof current === 'object' && current.lat != null && current.lng != null && current.mode)
    : isText
    ? textDraft.trim().length > 0
    : isBudget
    ? budgetAmount > 0
    : isPet || isParking
    ? Boolean(current?.id)
    : isHomePriorities || isLifestyle
    ? true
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
        <h1 className="font-display font-extrabold text-3xl mt-3 mb-6">
          <span className="rl-underline">{q.title}</span>
        </h1>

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

          {isCommute && (
            <div className="w-full space-y-3">
              <CommuteLocationInput
                comparisonId={id}
                value={textDraft}
                selectedLocation={current?.address ? current : null}
                onValueChange={setTextDraft}
                onSelect={(location) => onAnswer(q.id, location
                  ? { ...current, ...location }
                  : current?.mode ? { mode: current.mode } : null)}
              />
              <div className="flex flex-wrap justify-center gap-2" aria-label="Commute mode">
                {COMMUTE_MODES.map((mode) => (
                  <Chip
                    key={mode}
                    label={COMMUTE_MODE_LABEL[mode]}
                    selected={current?.mode === mode}
                    onClick={() => onAnswer(q.id, { ...(current ?? {}), mode })}
                  />
                ))}
              </div>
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

          {isPet && (
            <div className="w-full space-y-3">
              <div className="flex flex-wrap justify-center gap-2">
                {q.options.map((option) => (
                  <Chip
                    key={option.id}
                    label={option.label}
                    selected={current?.id === option.id}
                    onClick={() => {
                      onAnswer(q.id, option);
                      if (!option.hasPet) setTextDraft('');
                    }}
                  />
                ))}
              </div>
              {current?.hasPet && (
                <input
                  className="w-full border-2 border-ink bg-cream-raised rounded-full px-4 py-2.5 text-sm text-center focus:outline-none focus:border-signal"
                  placeholder="Optional: number, size, breed, or other details"
                  value={textDraft}
                  onChange={(event) => setTextDraft(event.target.value)}
                />
              )}
            </div>
          )}

          {isParking && (
            <div className="w-full space-y-3">
              <div className="flex flex-wrap justify-center gap-2">
                {q.options.map((option) => (
                  <Chip
                    key={option.id}
                    label={option.label}
                    selected={current?.id === option.id}
                    onClick={() => {
                      onAnswer(q.id, option);
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {isHomePriorities && (
            <div className="w-full space-y-4 text-left">
              <div
                className="min-h-12"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => assignHomePreference(event.dataTransfer.getData('text/plain'), null)}
              >
                <div className="flex flex-wrap gap-2">
                  {homeOptions
                    .filter((option) => !current?.ratings?.[option.label])
                    .map(preferenceTag)}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {HOME_PREFERENCE_BUCKETS.filter((bucket) => q.bucketIds.includes(bucket.id)).map((bucket) => (
                  <div
                    key={bucket.id}
                    className="rounded-2xl border-2 border-ink bg-cream-raised p-3 min-h-28"
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => assignHomePreference(event.dataTransfer.getData('text/plain'), bucket.id)}
                  >
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div>
                        <p className="font-display font-bold text-sm">{bucket.emoji} {bucket.label}</p>
                        <p className="text-[11px] text-ink/50">{bucket.hint}</p>
                      </div>
                      <button
                        type="button"
                        aria-hidden={!selectedPreferenceTag}
                        tabIndex={selectedPreferenceTag ? 0 : -1}
                        disabled={!selectedPreferenceTag}
                        className={`shrink-0 w-16 h-6 text-[10px] font-bold underline text-right hover:text-signal ${selectedPreferenceTag ? 'visible' : 'invisible'}`}
                        onClick={() => assignHomePreference(selectedPreferenceTag, bucket.id)}
                      >
                        Place here
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {homeOptions
                        .filter((option) => current?.ratings?.[option.label] === bucket.id)
                        .map(preferenceTag)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="h-5 text-center">
                <button
                  type="button"
                  aria-hidden={!(selectedPreferenceTag && current?.ratings?.[selectedPreferenceTag])}
                  tabIndex={selectedPreferenceTag && current?.ratings?.[selectedPreferenceTag] ? 0 : -1}
                  disabled={!(selectedPreferenceTag && current?.ratings?.[selectedPreferenceTag])}
                  className={`text-xs font-bold underline ${selectedPreferenceTag && current?.ratings?.[selectedPreferenceTag] ? 'visible' : 'invisible'}`}
                  onClick={() => assignHomePreference(selectedPreferenceTag, null)}
                >
                  Leave unranked
                </button>
              </div>

              <p className="text-xs text-ink/55 text-center">
                Drag a tag into a box, or tap a tag and then tap “Place here.” Leave anything unranked if it doesn&rsquo;t matter.
              </p>
            </div>
          )}

          {isLifestyle && (
            <div className="w-full space-y-5 text-left rounded-2xl border-2 border-ink bg-cream-raised p-4 shadow-[var(--shadow-sticker)]">
              <fieldset>
                <div className="flex items-baseline justify-between gap-3 mb-2">
                  <legend className="font-display font-bold text-sm">What do you like doing close to home?</legend>
                  <span className="text-xs text-ink/50">Up to 3</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {LIFESTYLE_OPTIONS.interests.map((option) => (
                    <Chip
                      key={option.id}
                      label={`${option.icon} ${option.label}`}
                      selected={(current?.interests ?? []).includes(option.id)}
                      onClick={() => toggleObjectList('interests', option.id, 3)}
                    />
                  ))}
                </div>
              </fieldset>

              <fieldset className="border-t-2 border-ink/10 pt-4">
                <div className="flex items-baseline justify-between gap-3 mb-2">
                  <legend className="font-display font-bold text-sm">What food would you love to have nearby?</legend>
                  <span className="text-xs text-ink/50">Up to 2</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {LIFESTYLE_OPTIONS.cuisines.map((option) => (
                    <Chip
                      key={option.id}
                      label={`${option.icon} ${option.label}`}
                      selected={(current?.cuisines ?? []).includes(option.id)}
                      onClick={() => toggleObjectList('cuisines', option.id, 2)}
                    />
                  ))}
                </div>
              </fieldset>

              <fieldset className="border-t-2 border-ink/10 pt-4">
                <legend className="font-display font-bold text-sm mb-2">How do groceries usually happen?</legend>
                <div className="flex flex-wrap gap-2">
                  {LIFESTYLE_OPTIONS.groceryHabits.map((option) => (
                    <Chip
                      key={option.id}
                      label={`${option.icon} ${option.label}`}
                      selected={current?.grocery_habit === option.id}
                      onClick={() => onAnswer(answerKey, {
                        ...(current ?? {}),
                        grocery_habit: current?.grocery_habit === option.id ? null : option.id,
                      })}
                    />
                  ))}
                </div>
              </fieldset>
            </div>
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
            {step === WIZARD_QUESTIONS.length - 1 ? 'Save priorities' : 'Next →'}
          </RLButton>

          <div className="flex items-center gap-4 mt-1">
            <button onClick={goBack} className="text-sm font-semibold text-ink/60 hover:underline">
              {step === 0 ? '← Back to listings' : '← Back'}
            </button>
          </div>

        </div>
      </div>
    </main>
  );
}
