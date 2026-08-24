'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import StepNav from '@/components/StepNav';
import ProgressBar from '@/components/ProgressBar';
import RaeSays from '@/components/RaeSays';
import Rae from '@/components/Rae';
import IconBadge from '@/components/IconBadge';
import Chip from '@/components/Chip';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';
import CommuteLocationInput from '@/components/CommuteLocationInput';
import PriorityHelpDrawer from '@/components/priorities/PriorityHelpDrawer';
import FloatingRaeHelp from '@/components/priorities/FloatingRaeHelp';
import { COMMUTE_MODES, COMMUTE_MODE_LABEL } from '@/lib/commuteModes';
import { HOME_AVOID_OPTIONS, HOME_WANT_OPTIONS } from '@/lib/homePreferences';
import { LIFESTYLE_OPTIONS, lifestyleSummaryItems } from '@/lib/lifestyleProfile';
import { furthestStepIndex } from '@/lib/steps';

const SECTIONS = [
  { id: 'budget', title: 'Budget', icon: 'dollar', color: 'zest', rae: 'Start with the number that really closes the tab. Everything else here can stay flexible or unknown.', tip: 'Tiny plot twist: rent never travels alone. Utilities, insurance, and required extras love a group chat.' },
  { id: 'commute', title: 'Commute', icon: 'transit', color: 'signal', rae: 'Use the trip you actually make most often. No regular commute is a perfectly useful answer.', tip: 'Use the trip you would complain about most if it took too long. That is usually the one that matters.' },
  { id: 'must_haves', title: 'Must-haves', icon: 'home', color: 'iris', rae: 'Keep Must-have for things that could genuinely rule a place out. Nice-to-have can stay nice.', tip: 'A fifth-floor walk-up is free cardio until it is grocery day. Be honest with yourself.' },
  { id: 'dealbreakers', title: 'Dealbreakers', icon: 'moon', color: 'coral', rae: 'Hard no means hard no. Prefer to avoid leaves room for a listing to make a very good counteroffer.', tip: 'If you would resent it by week two, it probably belongs here. Future-you has filed a request.' },
  { id: 'day_to_day', title: 'Day-to-day', icon: 'heart', color: 'coral', rae: 'Pick the routines you notice every week. Cuisine stays a bonus, not the main character.', tip: 'Listings describe countertops. I am more interested in what your Tuesday evening looks like.' },
];

function defaultAnswers(value = {}) {
  return {
    ...value,
    budget: { maximum: 3000, comfortable: null, moveIn: null, importance: 3, moveInImportance: 3, context: '', ...(value.budget ?? {}) },
    commute: { skip: false, address: '', lat: null, lng: null, mode: null, ...(value.commute ?? {}), targetMinutes: null },
    space: { importance: 3, ...(value.space ?? {}) },
    pet: value.pet ?? { id: 'none', label: 'No pet', hasPet: false },
    parking: value.parking ?? { id: 'none', label: 'No parking needed', needsParking: false },
    household: { sharing: false, totalPeople: 2, splitMethod: 'equal', userSharePercent: null, ...(value.household ?? {}) },
    home_priorities: { ratings: {}, ...(value.home_priorities ?? {}) },
    lifestyle: { interests: [], cuisines: [], grocery_habit: null, home_environment: null, ...(value.lifestyle ?? {}) },
    day_to_day_note: value.day_to_day_note ?? '',
  };
}

function money(value) {
  return value ? `$${Number(value).toLocaleString('en-US')}` : null;
}

function importanceLabel(value) {
  return { 1: 'Very low', 2: 'Low', 3: 'Medium', 4: 'High', 5: 'Very high' }[Number(value)] ?? 'Medium';
}

function naturalList(items) {
  const clean = items.filter(Boolean);
  if (clean.length < 2) return clean[0] ?? '';
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(', ')}, and ${clean.at(-1)}`;
}

const HOME_SUMMARY_PHRASES = {
  'In-unit laundry': 'in-unit laundry',
  'Air conditioning': 'air conditioning',
  Dishwasher: 'a dishwasher',
  'Outdoor space': 'outdoor space',
  'Bright natural light': 'bright natural light',
  'Doorman / secure entry': 'a doorman or secure entry',
};

const AVOID_SUMMARY_PHRASES = {
  'Walk-up': 'walk-ups',
  'Shared laundry': 'shared laundry',
  'Basement / ground floor': 'basement or ground-floor units',
  'Busy or noisy street': 'busy or noisy streets',
  'Long walk to transit': 'a long walk to transit',
  'Broker fee': 'broker fees',
};

function petSummary(pet) {
  if (!pet?.hasPet) return null;
  if (pet.id === 'cat') return 'You have a cat.';
  if (pet.id === 'dog') return 'You have a dog.';
  return 'You’re bringing pets.';
}

function parkingSummary(parking) {
  if (!parking?.needsParking) return null;
  if (parking.id === 'on_site_required') return 'You need on-site parking.';
  if (parking.id === 'nearby_paid_ok') return 'Paid parking nearby works for you.';
  if (parking.id === 'street_ok') return 'Street parking works for you.';
  return 'You need parking.';
}

function commuteVerb(mode) {
  return {
    walk: 'walk',
    bike: 'bike',
    drive: 'drive',
    transit: 'take transit',
  }[mode] ?? 'travel';
}

function CuteStar({ filled, size = 30 }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      className="block"
      style={{
        color: filled ? 'var(--color-signal)' : '#d7d5d1',
        filter: 'drop-shadow(0 1px 0 rgba(28, 28, 28, 0.18))',
      }}
    >
      <path
        d="
          M32 8
          C34 8 37 18 39 21
          C41 23 52 22 53 25
          C54 28 45 34 43 37
          C42 40 47 50 44 52
          C41 54 34 46 31 46
          C28 46 20 54 17 52
          C14 50 20 40 19 37
          C18 34 9 28 10 25
          C11 22 22 23 25 21
          C27 18 29 8 32 8
          Z
        "
        fill="currentColor"
        stroke="var(--color-ink)"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ImportanceControl({ value, onChange, label }) {
  const selected = Math.max(1, Math.min(5, Number(value) || 3));
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold">{label}</legend>
      <div className="px-0 py-0">
        <div className="flex items-center justify-between gap-4">
          <span className="shrink-0 text-left text-[11px] font-semibold text-ink/45">Barely matters</span>
          <div className="flex flex-1 items-center justify-center gap-1" role="radiogroup" aria-label={label}>
            {[1, 2, 3, 4, 5].map((weight) => (
              <button
                key={weight}
                type="button"
                role="radio"
                aria-checked={selected === weight}
                aria-label={`${weight} out of 5`}
                onClick={() => onChange(weight)}
                className="group grid h-11 w-11 place-items-center rounded-full transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                <CuteStar filled={weight <= selected} size={28} />
              </button>
            ))}
          </div>
          <span className="shrink-0 text-right text-[11px] font-semibold text-ink/45">Drives the decision</span>
        </div>
      </div>
    </fieldset>
  );
}

function NumberField({ label, value, onChange, required = false, hint }) {
  return (
    <label className="block text-left">
      <span className="mb-1.5 block text-sm font-bold">{label}{required ? ' *' : ''}</span>
      <div className="flex items-center rounded-xl border-2 border-ink bg-white px-3.5 py-2.5 focus-within:border-signal">
        <span className="text-ink/40">$</span>
        <input type="number" min="0" value={value ?? ''} onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))} className="min-w-0 flex-1 bg-transparent px-1 font-bold focus:outline-none" />
      </div>
      {hint && <span className="mt-1 block text-xs text-ink/50">{hint}</span>}
    </label>
  );
}

function MaximumBudgetSlider({ value, onChange }) {
  const amount = Math.min(8000, Math.max(1000, Number(value) || 3000));
  return (
    <div>
      <p className="mb-2 text-sm font-bold">Maximum monthly cost *</p>
      <div className="px-5 py-4">
        <output className="mb-4 block text-center font-display text-3xl font-extrabold">
          ${amount.toLocaleString('en-US')}<span className="text-base text-ink/55"> / month</span>
        </output>
        <input
          type="range"
          min="1000"
          max="8000"
          step="100"
          value={amount}
          aria-label="Maximum monthly cost"
          aria-valuetext={`$${amount.toLocaleString('en-US')} per month`}
          className="rl-budget-range w-full"
          style={{ '--range-progress': `${((amount - 1000) / 7000) * 100}%` }}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <div className="mt-1 flex justify-between text-xs font-semibold text-ink/45">
          <span>$1,000</span>
          <span>$8,000+</span>
        </div>
      </div>
      <p className="mt-1 text-xs text-ink/50">Rent, utilities, insurance, parking, pet fees, and required extras.</p>
    </div>
  );
}

function PreferenceRows({ options, ratings, buckets, onChange }) {
  return (
    <div className="space-y-2">
      {options.map((option) => (
        <div key={option.label} className="grid gap-2 rounded-xl border-2 border-ink/15 bg-white p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <p className="font-semibold">{option.icon} {option.label}</p>
          <div className="flex gap-1.5">
            {buckets.map((bucket) => (
              <button key={bucket.id} type="button" aria-pressed={ratings[option.label] === bucket.id} onClick={() => onChange(option.label, ratings[option.label] === bucket.id ? null : bucket.id)} className={`rounded-full border-2 border-ink px-2.5 py-1 text-[11px] font-bold ${ratings[option.label] === bucket.id ? bucket.active : 'bg-white text-ink/55'}`}>
                {bucket.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ReviewRow({ title, summary, importance, icon, color, wide = false, onEdit }) {
  const paragraphs = Array.isArray(summary) ? summary : [summary];
  return (
    <article className={`relative h-full rounded-2xl border-2 border-ink bg-white px-5 pb-5 pt-4 ${wide ? 'md:col-span-2' : ''}`}>
      <IconBadge icon={icon} color={color} size={56} sticker className="absolute -top-4 left-4 -rotate-3" />
      <div className="flex min-h-10 items-start justify-between gap-3 pl-14">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 className="font-display text-lg font-bold">{title}</h3>
          {importance && <span className="rounded-full border-2 border-ink bg-cream px-2.5 py-0.5 text-[11px] font-bold">{importance} priority</span>}
        </div>
        <button type="button" onClick={onEdit} className="shrink-0 text-sm font-bold underline decoration-2 underline-offset-4">Edit</button>
      </div>
      <div className="mt-3 space-y-2 text-sm font-medium leading-relaxed text-ink/65">
        {paragraphs.filter(Boolean).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </div>
    </article>
  );
}

export default function PrioritiesPage() {
  const { id } = useParams();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('draft');
  const [completed, setCompleted] = useState(false);
  const [screen, setScreen] = useState('section');
  const [sectionIndex, setSectionIndex] = useState(0);
  const [answers, setAnswers] = useState(() => defaultAnswers());
  const [savedAnswers, setSavedAnswers] = useState(() => defaultAnswers());
  const [editingFromReview, setEditingFromReview] = useState(false);
  const [intervention, setIntervention] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpInitialInput, setHelpInitialInput] = useState('');
  const [helpThread, setHelpThread] = useState([]);

  useEffect(() => {
    let active = true;
    fetch(`/api/comparisons/${id}/priorities`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (!active) return;
        const normalized = defaultAnswers(result.answers);
        setAnswers(normalized);
        setSavedAnswers(normalized);
        setStatus(result.status);
        setCompleted(result.completed);
        setIntervention(result.current_intervention);
        const introSeen = sessionStorage.getItem(`rentwise:priorities-intro:${id}`);
        setScreen(result.completed ? 'review' : result.started || introSeen ? 'section' : 'intro');
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const section = SECTIONS[sectionIndex];
  const ratings = answers.home_priorities?.ratings ?? {};
  const raeTip = section.id === 'day_to_day' && answers.lifestyle.interests.includes('cafes')
    ? 'Café person. Noted—I’ll look for coffee that does not require a commute of its own.'
    : section.id === 'budget' && answers.household?.sharing
      ? `Roommate math is on: shared housing costs are split between ${answers.household.totalPeople}, and I’ll keep the full total visible too.`
      : section.tip;

  const updateAnswer = useCallback((key, patch) => {
    setAnswers((current) => ({ ...current, [key]: { ...(current[key] ?? {}), ...patch } }));
  }, []);
  const closeHelp = useCallback(() => { setHelpOpen(false); setHelpInitialInput(''); }, []);

  function openHelp(initialInput = '') {
    setHelpInitialInput(initialInput);
    setHelpOpen(true);
  }

  function setRating(label, bucket) {
    setAnswers((current) => {
      const nextRatings = { ...(current.home_priorities?.ratings ?? {}) };
      if (bucket) nextRatings[label] = bucket;
      else delete nextRatings[label];
      return { ...current, home_priorities: { ratings: nextRatings } };
    });
  }

  async function saveDraft(nextAnswers = answers) {
    const response = await fetch(`/api/comparisons/${id}/priorities`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers: nextAnswers }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save your priorities.');
    const normalized = defaultAnswers(result.answers);
    setAnswers(normalized);
    setSavedAnswers(normalized);
    setStatus('conversation');
    return normalized;
  }

  async function requestReview() {
    const response = await fetch(`/api/comparisons/${id}/priorities`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'review' }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not review your priorities.');
    setIntervention(result.intervention);
    setScreen('review');
  }

  async function nextSection() {
    setBusy(true); setError('');
    try {
      await saveDraft();
      if (sectionIndex === SECTIONS.length - 1) await requestReview();
      else setSectionIndex((index) => index + 1);
    } catch (requestError) {
      setError(requestError.message);
    } finally { setBusy(false); }
  }

  async function runComparison() {
    if (completed) {
      router.push(`/compare/${id}/results`);
      return;
    }
    setBusy(true); setError('');
    try {
      if (intervention) {
        const deferResponse = await fetch(`/api/comparisons/${id}/priorities`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'decide_later' }),
        });
        if (!deferResponse.ok) throw new Error((await deferResponse.json()).error);
      }
      const response = await fetch(`/api/comparisons/${id}/priorities`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'run' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not run the comparison.');
      router.push(result.resultsUrl);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function saveEditAndReturn() {
    setBusy(true); setError('');
    try {
      await saveDraft();
      const response = await fetch(`/api/comparisons/${id}/priorities`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'run' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not update the comparison.');
      router.push(result.resultsUrl);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function answerIntervention(choiceId) {
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/comparisons/${id}/priorities`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'answer_intervention', choiceId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      const normalized = defaultAnswers(result.answers);
      setAnswers(normalized); setSavedAnswers(normalized); setIntervention(null);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function decideLater() {
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/comparisons/${id}/priorities`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'decide_later' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setIntervention(null);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  function editSection(index) {
    setEditingFromReview(true); setSectionIndex(index); setScreen('section'); setError('');
  }

  function cancelEdit() {
    setAnswers(savedAnswers); setEditingFromReview(false); setScreen('review'); setError('');
  }

  function applyHelpSuggestion(suggestion) {
    const { household, notes, ...sectionPatch } = suggestion.patch ?? {};
    if (household) updateAnswer('household', household);
    if (suggestion.section === 'budget') updateAnswer('budget', sectionPatch);
    if (suggestion.section === 'commute') updateAnswer('commute', suggestion.patch);
    if (['must_haves', 'dealbreakers'].includes(suggestion.section)) {
      for (const [label, bucket] of Object.entries(suggestion.patch.ratings)) setRating(label, bucket);
    }
    if (suggestion.section === 'day_to_day') {
      updateAnswer('lifestyle', sectionPatch);
      if (notes) setAnswers((current) => ({ ...current, day_to_day_note: notes }));
    }
    setHelpOpen(false);
    setHelpInitialInput('');
  }

  const reviewRows = useMemo(() => {
    const homeRatings = answers.home_priorities?.ratings ?? {};
    const mustHave = Object.entries(homeRatings)
      .filter(([, value]) => value === 'must_have')
      .map(([label]) => HOME_SUMMARY_PHRASES[label] ?? label.toLowerCase());
    const niceToHave = Object.entries(homeRatings)
      .filter(([, value]) => value === 'nice_to_have')
      .map(([label]) => HOME_SUMMARY_PHRASES[label] ?? label.toLowerCase());
    const hardNo = Object.entries(homeRatings)
      .filter(([, value]) => value === 'must_avoid')
      .map(([label]) => AVOID_SUMMARY_PHRASES[label] ?? label.toLowerCase());
    const preferAvoid = Object.entries(homeRatings)
      .filter(([, value]) => value === 'prefer_avoid')
      .map(([label]) => AVOID_SUMMARY_PHRASES[label] ?? label.toLowerCase());
    const lifestyle = lifestyleSummaryItems({ lifestyle_preferences: answers.lifestyle });
    const budgetSummary = [];
    if (answers.budget.maximum) {
      budgetSummary.push(answers.budget.comfortable
        ? `Your monthly budget is up to ${money(answers.budget.maximum)}, with ${money(answers.budget.comfortable)} feeling comfortable.`
        : `Your monthly budget tops out at ${money(answers.budget.maximum)}.`);
    }
    if (answers.budget.moveIn) budgetSummary.push(`You can put up to ${money(answers.budget.moveIn)} toward move-in costs.`);
    if (answers.household?.sharing) {
      const people = Math.max(2, Number(answers.household.totalPeople) || 2);
      budgetSummary.push(people === 2
        ? 'You’re splitting shared housing costs evenly with one roommate.'
        : `You’re splitting shared housing costs evenly among ${people} people.`);
    }

    const mustSummary = [
      mustHave.length ? `Your non-negotiables are ${naturalList(mustHave)}.` : null,
      niceToHave.length ? `${naturalList(niceToHave)} ${niceToHave.length === 1 ? 'would be a nice bonus' : 'would be nice bonuses'}.` : null,
      petSummary(answers.pet),
      parkingSummary(answers.parking),
    ].filter(Boolean);

    const avoidSummary = [
      hardNo.length ? `You won’t accept ${naturalList(hardNo)}.` : null,
      preferAvoid.length ? `You’d rather avoid ${naturalList(preferAvoid)}.` : null,
    ].filter(Boolean);

    const dayToDaySummary = [];
    if (lifestyle.interests.length) dayToDaySummary.push(`You like having ${naturalList(lifestyle.interests.map((item) => item.toLowerCase()))} close to home.`);
    if (answers.lifestyle.grocery_habit === 'walk_nearby') dayToDaySummary.push('You prefer to walk to a nearby grocery store.');
    if (answers.lifestyle.grocery_habit === 'weekly_run') dayToDaySummary.push('Groceries are usually one big weekly run.');
    if (answers.lifestyle.grocery_habit === 'delivery') dayToDaySummary.push('You usually have groceries delivered.');
    if (answers.lifestyle.grocery_habit === 'specialty_markets') dayToDaySummary.push('Having specialty markets nearby matters to you.');
    if (answers.lifestyle.grocery_habit === 'rarely_cook') dayToDaySummary.push('You rarely cook, so easy food options matter more.');
    if (answers.lifestyle.home_environment === 'peace_quiet') dayToDaySummary.push('At home, you want peace and quiet.');
    if (answers.lifestyle.home_environment === 'little_life') dayToDaySummary.push('You like a little neighborhood energy outside.');
    if (answers.lifestyle.home_environment === 'middle_of_things') dayToDaySummary.push('You want to feel right in the middle of things.');
    if (lifestyle.cuisines.length) dayToDaySummary.push(`${naturalList(lifestyle.cuisines.map((item) => `${item} food`))} ${lifestyle.cuisines.length === 1 ? 'is' : 'are'} a nice bonus.`);
    if (answers.day_to_day_note?.trim()) {
      const note = answers.day_to_day_note.trim();
      dayToDaySummary.push(`You also told Rae: “${note.length > 160 ? `${note.slice(0, 157).trim()}…` : note}”`);
    }

    return [
      { title: 'Budget', icon: 'dollar', color: 'zest', importance: importanceLabel(answers.budget.importance), summary: budgetSummary.length ? budgetSummary : ['You’re keeping the budget flexible.'] },
      { title: 'Commute', icon: 'transit', color: 'signal', importance: answers.commute.skip ? null : importanceLabel(answers.commute.importance), summary: [answers.commute.skip ? 'You don’t have a regular commute to plan around.' : `You usually ${commuteVerb(answers.commute.mode)} to ${answers.commute.address}.`] },
      { title: 'Must-haves', icon: 'home', color: 'iris', summary: mustSummary.length ? mustSummary : ['You’re staying flexible on apartment features.'] },
      { title: 'Dealbreakers', icon: 'moon', color: 'coral', summary: avoidSummary.length ? avoidSummary : ['You haven’t ruled anything out.'] },
      { title: 'Day-to-day', icon: 'heart', color: 'coral', wide: true, summary: dayToDaySummary.length ? dayToDaySummary : ['You’re keeping day-to-day preferences open.'] },
    ];
  }, [answers]);

  if (loading) return <main className="min-h-screen px-6 py-10 text-center text-sm text-ink/55">Loading your priorities…</main>;

  return (
    <main className="relative min-h-screen overflow-hidden px-6 py-8">
      <Blob top="8%" left="88%" color="iris" size={300} opacity={0.42} />
      <Blob top="88%" left="8%" color="zest" size={260} shape={1} opacity={0.35} />
      <div className={`relative mx-auto ${screen === 'review' ? 'max-w-4xl' : 'max-w-2xl'}`}>
        <StepNav comparisonId={id} currentIndex={1} furthestIndex={Math.max(1, furthestStepIndex(status))} prioritiesComplete={completed} />

        {screen === 'intro' ? (
          <section className="mx-auto flex min-h-[62vh] max-w-xl flex-col items-center justify-center text-center">
            <Rae size={132} expression="happy" className="mb-3" />
            <div className="w-full rounded-2xl border-2 border-ink bg-white px-5 py-4 text-left shadow-[var(--shadow-sticker-sm)]">
              <p className="text-base font-semibold leading-relaxed">Before I compare these places, I need to know what actually matters to you. Most questions are quick. If the answer is &ldquo;it depends,&rdquo; or the form misses something important, you&rsquo;ll find me in the bottom-right.</p>
            </div>
            <p className="mt-5 text-sm font-semibold text-ink/55">Forms have limits. Fortunately, I have a chat bubble.</p>
            <RLButton size="lg" className="mt-6" onClick={() => { sessionStorage.setItem(`rentwise:priorities-intro:${id}`, 'seen'); setScreen('section'); }}>Let&rsquo;s get into it</RLButton>
          </section>
        ) : screen === 'review' ? (
          <>
            <header className="mb-7 text-center">
              <p className="mb-1 text-sm font-semibold text-ink/50">{completed ? 'Your priorities' : 'Review your priorities'}</p>
              <h1 className="font-display text-3xl font-extrabold">Here&rsquo;s what Rae will use</h1>
              <p className="mt-2 text-sm text-ink/60">These are the things Rae is using to compare your listings.</p>
            </header>
            <div className="grid gap-x-4 gap-y-7 pt-3 md:grid-cols-2">
              {reviewRows.map((row, index) => <ReviewRow key={row.title} {...row} onEdit={() => editSection(index)} />)}
            </div>
            {intervention && (
              <section className="mt-6 rounded-2xl border-2 border-ink bg-white p-4 shadow-[var(--shadow-sticker-sm)]">
                <RaeSays wide>{intervention.message}</RaeSays>
                <div className="mt-4 flex flex-wrap gap-2 pl-[4.25rem]">
                  {intervention.options?.map((option) => <button key={option.id} type="button" disabled={busy} onClick={() => answerIntervention(option.id)} className="rounded-full border-2 border-ink bg-cream px-3 py-2 text-xs font-bold hover:bg-zest">{option.label}</button>)}
                  <button type="button" disabled={busy} onClick={decideLater} className="px-3 py-2 text-xs font-bold text-ink/55 underline">Decide later</button>
                </div>
              </section>
            )}
            {error && <p role="alert" className="mt-4 rounded-xl border-2 border-coral bg-white p-3 text-sm font-semibold text-coral">{error}</p>}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-5">
              <RLButton size="lg" onClick={runComparison} disabled={busy}>{busy ? 'Running comparison…' : completed ? 'Back to results' : 'Run comparison'}</RLButton>
              {completed && <button type="button" onClick={() => router.push(`/compare/${id}/results`)} className="text-sm font-bold text-ink/55 underline">Cancel</button>}
            </div>
          </>
        ) : (
          <>
            <ProgressBar current={sectionIndex + 1} total={SECTIONS.length} />
            <div className="mt-6 text-center">
              <div className="mb-2 flex justify-center"><IconBadge icon={section.icon} color={section.color} size={52} /></div>
              <h1 className="font-display text-3xl font-extrabold"><HandDrawnUnderline variant={1}>{section.title}</HandDrawnUnderline></h1>
              <p className="mx-auto mt-2 max-w-lg text-sm text-ink/60">{section.rae}</p>
            </div>

            <section className="mt-6 rounded-2xl border-2 border-ink bg-cream-raised p-4 shadow-[var(--shadow-sticker-sm)] sm:p-5">
              {section.id === 'budget' && (
                <div className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2"><MaximumBudgetSlider value={answers.budget.maximum ?? answers.budget.amount} onChange={(maximum) => updateAnswer('budget', { maximum, amount: maximum })} /></div>
                    <NumberField label="Comfortable monthly cost" value={answers.budget.comfortable} onChange={(comfortable) => updateAnswer('budget', { comfortable })} hint="Optional · Where the monthly cost still feels easy." />
                    <NumberField label="Move-in cash" value={answers.budget.moveIn} onChange={(moveIn) => updateAnswer('budget', { moveIn })} hint="Optional · Leave blank if you do not know yet." />
                  </div>
                  {answers.budget.comfortable && answers.budget.maximum && answers.budget.comfortable > answers.budget.maximum && <p className="text-sm font-semibold text-coral">Comfortable cost cannot be above your maximum.</p>}
                  <ImportanceControl label="How much should monthly cost drive the decision?" value={answers.budget.importance} onChange={(importance) => updateAnswer('budget', { importance })} />
                  <ImportanceControl label="How much should move-in cash drive the decision?" value={answers.budget.moveInImportance} onChange={(moveInImportance) => updateAnswer('budget', { moveInImportance })} />
                </div>
              )}

              {section.id === 'commute' && (
                <div className="space-y-5">
                  {answers.commute.skip ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-ink bg-zest px-4 py-3">
                      <p className="text-sm font-bold">No regular commute</p>
                      <button type="button" onClick={() => updateAnswer('commute', { skip: false })} className="text-xs font-bold underline">Add one</button>
                    </div>
                  ) : <>
                    <div>
                      <p className="mb-2 text-sm font-bold">Where do you usually need to go?</p>
                      <CommuteLocationInput comparisonId={id} value={answers.commute.address ?? ''} selectedLocation={answers.commute.lat != null && answers.commute.lng != null ? answers.commute : null} onValueChange={(address) => updateAnswer('commute', { address, lat: null, lng: null })} onSelect={(location) => updateAnswer('commute', location ? { ...location, skip: false } : { lat: null, lng: null })} />
                    </div>
                    <div><p className="mb-2 text-sm font-bold">Travel mode</p><div className="flex flex-wrap gap-2">{COMMUTE_MODES.map((mode) => <Chip key={mode} label={COMMUTE_MODE_LABEL[mode]} selected={answers.commute.mode === mode} onClick={() => updateAnswer('commute', { mode })} />)}</div></div>
                    <ImportanceControl label="How much should commute drive the decision?" value={answers.commute.importance} onChange={(importance) => updateAnswer('commute', { importance })} />
                    <button type="button" onClick={() => updateAnswer('commute', { skip: true })} className="text-sm font-bold text-ink/50 underline decoration-2 underline-offset-4">I don&rsquo;t have a regular commute</button>
                  </>}
                </div>
              )}

              {section.id === 'must_haves' && (
                <div className="space-y-5">
                  <PreferenceRows options={HOME_WANT_OPTIONS} ratings={ratings} buckets={[{ id: 'nice_to_have', label: 'Nice to have', active: 'bg-iris-soft' }, { id: 'must_have', label: 'Must-have', active: 'bg-zest' }]} onChange={setRating} />
                  <div className="border-t-2 border-ink/10 pt-4"><ImportanceControl label="How much should apartment size drive the decision?" value={answers.space.importance} onChange={(importance) => updateAnswer('space', { importance })} /></div>
                  <div className="border-t-2 border-ink/10 pt-4"><p className="mb-2 text-sm font-bold">Bringing a pet?</p><div className="flex flex-wrap gap-2">{[{ id: 'none', label: 'No pet', hasPet: false }, { id: 'cat', label: 'Cat', hasPet: true }, { id: 'dog', label: 'Dog', hasPet: true }, { id: 'other', label: 'Other / multiple', hasPet: true }].map((option) => <Chip key={option.id} label={option.label} selected={answers.pet.id === option.id} onClick={() => setAnswers((current) => ({ ...current, pet: option }))} />)}</div></div>
                  <div className="border-t-2 border-ink/10 pt-4"><p className="mb-2 text-sm font-bold">Parking</p><div className="flex flex-wrap gap-2">{[{ id: 'none', label: 'No parking needed', needsParking: false }, { id: 'on_site_required', label: 'On-site required', needsParking: true }, { id: 'nearby_paid_ok', label: 'Nearby paid is okay', needsParking: true }, { id: 'street_ok', label: 'Street parking is okay', needsParking: true }].map((option) => <Chip key={option.id} label={option.label} selected={answers.parking.id === option.id} onClick={() => setAnswers((current) => ({ ...current, parking: option }))} />)}</div></div>
                </div>
              )}

              {section.id === 'dealbreakers' && <PreferenceRows options={HOME_AVOID_OPTIONS} ratings={ratings} buckets={[{ id: 'prefer_avoid', label: 'Prefer to avoid', active: 'bg-cream' }, { id: 'must_avoid', label: 'Hard no', active: 'bg-coral/25' }]} onChange={setRating} />}

              {section.id === 'day_to_day' && (
                <div className="space-y-5 text-left">
                  <RaeSays wide expression="happy">Okay, now the part listings are bad at explaining: what makes a neighborhood feel like yours?</RaeSays>
                  <label className="block rounded-2xl border-2 border-ink/15 bg-white p-4">
                    <span className="mb-1.5 block text-sm font-bold">Tell me more about your dream apartment</span>
                    <span className="mb-2 block text-xs text-ink/50">Roommates, routines, neighborhood energy—anything the choices below might miss.</span>
                    <textarea rows={4} maxLength={700} value={answers.day_to_day_note} onChange={(event) => setAnswers((current) => ({ ...current, day_to_day_note: event.target.value }))} placeholder="e.g. I’m splitting the apartment with a roommate, I work late, and I want somewhere that still feels alive when I get home." className="w-full resize-y rounded-xl border-2 border-ink bg-cream-raised px-4 py-3 text-sm focus:outline-none focus:border-signal" />
                    {answers.household?.sharing && <p className="mt-2 inline-flex rounded-full border-2 border-ink bg-zest px-3 py-1 text-xs font-bold">Shared costs split between {answers.household.totalPeople}</p>}
                    {answers.day_to_day_note.trim() && (
                      <button type="button" onClick={() => openHelp(`Here is what I want you to know: ${answers.day_to_day_note.trim()}`)} className="mt-2 text-sm font-bold text-signal underline decoration-2 underline-offset-4">Let Rae turn this into usable priorities</button>
                    )}
                  </label>
                  <fieldset><legend className="mb-2 text-sm font-bold">What do you like having close to home? <span className="font-normal text-ink/45">Pick up to 3</span></legend><div className="flex flex-wrap gap-2">{LIFESTYLE_OPTIONS.interests.map((option) => <Chip key={option.id} label={`${option.icon} ${option.label}`} selected={answers.lifestyle.interests.includes(option.id)} onClick={() => { const list = answers.lifestyle.interests; const next = list.includes(option.id) ? list.filter((id) => id !== option.id) : list.length < 3 ? [...list, option.id] : list; updateAnswer('lifestyle', { interests: next, ...(option.id === 'restaurants_takeout' && list.includes(option.id) ? { cuisines: [] } : {}) }); }} />)}</div></fieldset>
                  <fieldset className="border-t-2 border-ink/10 pt-4"><legend className="mb-2 text-sm font-bold">How do groceries usually happen?</legend><div className="flex flex-wrap gap-2">{LIFESTYLE_OPTIONS.groceryHabits.map((option) => <Chip key={option.id} label={`${option.icon} ${option.label}`} selected={answers.lifestyle.grocery_habit === option.id} onClick={() => updateAnswer('lifestyle', { grocery_habit: answers.lifestyle.grocery_habit === option.id ? null : option.id })} />)}</div></fieldset>
                  <fieldset className="border-t-2 border-ink/10 pt-4"><legend className="mb-2 text-sm font-bold">What feels better when you&rsquo;re home?</legend><div className="flex flex-wrap gap-2">{LIFESTYLE_OPTIONS.homeEnvironments.map((option) => <Chip key={option.id} label={`${option.icon} ${option.label}`} selected={answers.lifestyle.home_environment === option.id} onClick={() => updateAnswer('lifestyle', { home_environment: answers.lifestyle.home_environment === option.id ? null : option.id })} />)}</div></fieldset>
                  {(answers.lifestyle.interests.includes('restaurants_takeout') || answers.lifestyle.cuisines.length > 0) && <fieldset className="border-t border-dashed border-ink/20 pt-4"><legend className="mb-2 text-xs font-bold">Cuisine bonus <span className="font-normal text-ink/45">Optional · Pick up to 2</span></legend><div className="flex flex-wrap gap-2">{LIFESTYLE_OPTIONS.cuisines.map((option) => <Chip key={option.id} size="xs" label={`${option.icon} ${option.label}`} selected={answers.lifestyle.cuisines.includes(option.id)} onClick={() => { const list = answers.lifestyle.cuisines; updateAnswer('lifestyle', { cuisines: list.includes(option.id) ? list.filter((id) => id !== option.id) : list.length < 2 ? [...list, option.id] : list }); }} />)}</div></fieldset>}
                </div>
              )}
            </section>

            {error && <p role="alert" className="mt-4 rounded-xl border-2 border-coral bg-white p-3 text-sm font-semibold text-coral">{error}</p>}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
              <RLButton size="lg" onClick={editingFromReview ? saveEditAndReturn : nextSection} disabled={busy || (section.id === 'budget' && (!answers.budget.maximum || (answers.budget.comfortable && answers.budget.comfortable > answers.budget.maximum))) || (section.id === 'commute' && !answers.commute.skip && (!answers.commute.address || answers.commute.lat == null || answers.commute.lng == null || !answers.commute.mode))}>{busy ? 'Saving…' : editingFromReview ? 'Save & update comparison' : sectionIndex === SECTIONS.length - 1 ? 'Review priorities' : 'Next →'}</RLButton>
              <button type="button" onClick={editingFromReview ? cancelEdit : () => sectionIndex === 0 ? router.push(`/compare/${id}/listings`) : setSectionIndex((index) => index - 1)} className="text-sm font-bold text-ink/55 underline">{editingFromReview ? 'Cancel' : 'Back'}</button>
            </div>
          </>
        )}
      </div>
      {screen === 'section' && <FloatingRaeHelp key={section.id} comparisonId={id} section={section.id} tip={raeTip} onOpen={() => openHelp()} />}
      {helpOpen && <PriorityHelpDrawer open onClose={closeHelp} comparisonId={id} section={section.id} draft={answers} thread={helpThread} onThreadChange={setHelpThread} onUseSuggestion={applyHelpSuggestion} initialInput={helpInitialInput} />}
    </main>
  );
}
