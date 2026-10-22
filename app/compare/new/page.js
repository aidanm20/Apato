'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import AddPropertyForm from '@/components/AddPropertyForm';
import PropertyEditor from '@/components/PropertyEditor';
import StepNav from '@/components/StepNav';
import RaeSays from '@/components/RaeSays';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import IconBadge from '@/components/IconBadge';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';
import { furthestStepIndex } from '@/lib/steps';

const TASK_CHOICES = [
  {
    key: 'explore',
    icon: 'match',
    color: 'signal',
    title: 'Find apartments',
    body: 'Start with what matters to you and see suitable options from tracked inventory.',
    comingSoon: true,
  },
  {
    key: 'compare',
    icon: 'home',
    color: 'iris',
    title: 'Compare my listings',
    body: 'Add two or three listings you’ve already found and put them side by side.',
    mode: 'compare',
  },
  {
    key: 'single',
    icon: 'heart',
    color: 'coral',
    title: 'Review my top choice',
    body: 'Check one place before you commit, without adding alternatives.',
    mode: 'single',
  },
];

export default function NewComparisonPage() {
  return (
    <Suspense fallback={null}>
      <NewComparisonPageInner />
    </Suspense>
  );
}

function NewComparisonPageInner() {
  const searchParams = useSearchParams();
  const mode = searchParams.get('mode') === 'single' ? 'single' : searchParams.get('mode') === 'compare' ? 'compare' : null;
  const existingId = searchParams.get('caseId');

  if (!mode) {
    return <TaskChoiceScreen />;
  }

  // Existing cases normally retain their original mode. The explicit
  // "Add another listing" action passes mode=compare to widen a single review.
  return <ImportFlow mode={mode} existingId={existingId} />;
}

function TaskChoiceScreen() {
  const router = useRouter();

  function handleChoice(choice) {
    // "Explore listing options" isn't built yet (needs a recommendation engine
    // against tracked inventory) — route into the same manual-import flow as
    // "a few listings to compare" rather than a dead end.
    const mode = choice.mode ?? 'compare';
    router.push(`/compare/new?mode=${mode}`);
  }

  return (
    <main className="relative min-h-screen px-6 py-10 overflow-hidden">
      <Blob top="8%" left="88%" color="iris" size={340} opacity={0.65} />
      <Blob top="92%" left="10%" color="zest" size={320} shape={1} opacity={0.5} />
      <Blob top="18%" left="8%" color="coral" size={200} shape={2} opacity={0.28} />
      <Blob top="70%" left="78%" color="signal" size={220} shape={3} opacity={0.25} />

      <div className="relative max-w-2xl mx-auto text-center">
        <div className="inline-block mb-6 text-left">
          <RaeSays>Let&rsquo;s start where you are.</RaeSays>
        </div>
        <h1 className="font-display font-extrabold text-3xl md:text-4xl mb-8">
          What are you here to <HandDrawnUnderline variant={1}>do?</HandDrawnUnderline>
        </h1>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
          {TASK_CHOICES.map((choice) => (
            <button
              key={choice.key}
              type="button"
              onClick={() => handleChoice(choice)}
              className="relative bg-cream-raised border-2 border-ink rounded-2xl p-5 text-left hover:-translate-y-0.5 hover:shadow-[var(--shadow-sticker-sm)] transition-all"
            >
              {choice.comingSoon && (
                <span className="absolute top-3 right-3 text-[10px] font-bold uppercase tracking-wide text-ink/60 border-2 border-ink rounded-full px-2 py-0.5 bg-cream">
                  Soon
                </span>
              )}
              <IconBadge icon={choice.icon} color={choice.color} />
              <p className="font-display font-bold text-base mt-3 mb-1">{choice.title}</p>
              <p className="text-sm text-ink/70">{choice.body}</p>
            </button>
          ))}
        </div>

        <Link href="/account" className="inline-block mt-8 text-sm font-semibold text-signal hover:underline">
          I already have a Shortlist
        </Link>
      </div>
    </main>
  );
}

const MODE_COPY = {
  compare: {
    title: 'Add your listings',
    intro: 'Add up to three listings you’ve already found. Confirm each one before moving on.',
    emptyHint: 'Paste a listing link, upload images, or enter details manually to add your first listing.',
    max: 3,
    min: 2,
    belowMinHint: 'add at least 2 to compare',
  },
  single: {
    title: 'Add your listing',
    intro: 'Add the listing you’re considering. Confirm it’s correct before continuing.',
    emptyHint: 'Paste a listing link, upload images, or enter details manually to add it.',
    max: 1,
    min: 1,
    belowMinHint: 'add the apartment to continue',
  },
};

function ImportFlow({ mode, existingId }) {
  const router = useRouter();
  const copy = MODE_COPY[mode];
  const [comparisonId, setComparisonId] = useState(null);
  const [comparisonStatus, setComparisonStatus] = useState(null);
  const [properties, setProperties] = useState([]);
  const [initError, setInitError] = useState('');
  const [actionError, setActionError] = useState('');
  const [listingsDirty, setListingsDirty] = useState(false);
  const [returningToResults, setReturningToResults] = useState(false);
  const [addFormOpen, setAddFormOpen] = useState(!existingId);
  const createdRef = useRef(false);

  useEffect(() => {
    if (createdRef.current) return;
    createdRef.current = true;

    if (existingId) {
      fetch(`/api/comparisons/${existingId}`)
        .then((r) => r.json())
        .then((data) => {
          if (data.error) throw new Error(data.error);
          // A link/photo row whose scrape or extraction never succeeded has no
          // raw_extracted and was never shown to the user (AddPropertyForm
          // only calls onAdded after it's filled). Older failed attempts left
          // these behind; they'd otherwise appear as blank listings that block
          // Continue and use up a listing slot, so clean them up here.
          const all = data.properties ?? [];
          const isAbandonedDraft = (p) => ['link', 'photo'].includes(p.source) && !p.user_confirmed && p.raw_extracted == null;
          for (const p of all.filter(isAbandonedDraft)) {
            fetch(`/api/comparisons/${data.comparison.id}/properties/${p.id}`, { method: 'DELETE' }).catch(() => {});
          }
          setComparisonId(data.comparison.id);
          setComparisonStatus(data.comparison.status);
          setProperties(all.filter((p) => !isAbandonedDraft(p)));
          setAddFormOpen(data.comparison.status !== 'generated');
        })
        .catch((err) => setInitError(err.message));
      return;
    }

    fetch('/api/comparisons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: mode === 'single' ? 'single_listing_fit' : 'comparison' }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setComparisonId(data.comparison.id);
        setComparisonStatus(data.comparison.status);
      })
      .catch((err) => setInitError(err.message));
  }, [existingId, mode]);

  function handleAdded(property) {
    setProperties((prev) => [...prev, property]);
    if (comparisonStatus === 'generated') {
      setListingsDirty(true);
      setAddFormOpen(false);
    }
  }

  async function handleSaveProperty(propertyId, fields) {
    const res = await fetch(`/api/comparisons/${comparisonId}/properties/${propertyId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not save this listing.');

    setProperties((prev) => prev.map((p) => (p.id === propertyId ? data.property : p)));
    if (comparisonStatus === 'generated') setListingsDirty(true);
    return data.property;
  }

  async function handleDeleteProperty(propertyId) {
    setActionError('');
    try {
      const response = await fetch(`/api/comparisons/${comparisonId}/properties/${propertyId}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not remove this listing.');
      setProperties((prev) => prev.filter((p) => p.id !== propertyId));
      if (comparisonStatus === 'generated') setListingsDirty(true);
    } catch (error) {
      setActionError(error.message);
    }
  }

  async function handlePrimaryAction() {
    if (comparisonStatus !== 'generated') {
      router.push(`/compare/${comparisonId}/priorities`);
      return;
    }
    if (!listingsDirty) {
      router.push(`/compare/${comparisonId}/results`);
      return;
    }

    setReturningToResults(true);
    setActionError('');
    try {
      const response = await fetch(`/api/comparisons/${comparisonId}/generate`, { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not update the comparison.');
      router.push(`/compare/${comparisonId}/results`);
    } catch (error) {
      setActionError(error.message);
      setReturningToResults(false);
    }
  }

  const canContinue =
    properties.length >= copy.min && properties.every((p) => p.user_confirmed);
  const hasResults = comparisonStatus === 'generated';

  if (initError) {
    return (
      <main className="min-h-screen px-6 py-10 max-w-3xl mx-auto">
        <p className="text-sm text-ink bg-coral/15 border-2 border-coral rounded-2xl px-4 py-3">
          Couldn&rsquo;t start a Shortlist: {initError}
        </p>
      </main>
    );
  }

  const confirmedCount = properties.filter((p) => p.user_confirmed).length;
  const needsConfirmation = properties.length > 0 && confirmedCount < properties.length;
  const continueRequirements = [
    ...(properties.length < copy.min ? [copy.belowMinHint] : []),
    ...(needsConfirmation ? ['confirm each added listing'] : []),
  ];

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="6%" left="90%" color="coral" size={300} opacity={0.45} />
      <Blob top="88%" left="8%" color="iris" size={260} shape={1} opacity={0.4} />
      <Blob top="20%" left="6%" color="zest" size={180} shape={2} opacity={0.28} />
      <Blob top="60%" left="82%" color="signal" size={190} shape={3} opacity={0.25} />
      <div className="relative px-6 py-10 max-w-3xl mx-auto">
      {comparisonId && (
        <StepNav
          comparisonId={comparisonId}
          currentIndex={0}
          furthestIndex={hasResults ? furthestStepIndex('generated') : canContinue ? furthestStepIndex('draft') : 0}
          prioritiesComplete={hasResults}
        />
      )}

      <h1 className="font-display font-extrabold text-2xl mb-1">{copy.title}</h1>
      <p className="text-ink/70 mb-6">{copy.intro}</p>

      {properties.length === 0 && (
        <div className="border-2 border-dashed border-ink/40 rounded-2xl p-6 mb-6 text-center">
          <p className="text-sm text-ink/70">{copy.emptyHint}</p>
        </div>
      )}

      <div className="space-y-4 mb-6">
        {properties.map((p, i) => (
          <PropertyEditor
            key={p.id}
            property={p}
            index={i}
            onSave={(fields) => handleSaveProperty(p.id, fields)}
            onDelete={handleDeleteProperty}
          />
        ))}
      </div>

      {comparisonId && properties.length < copy.max && (
        <div className="mb-6">
          {hasResults && !addFormOpen ? (
            <button
              type="button"
              onClick={() => setAddFormOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl border-2 border-ink bg-cream-raised px-5 py-4 text-left font-display font-bold transition-transform hover:-translate-y-0.5 hover:shadow-[var(--shadow-sticker-sm)]"
              aria-expanded="false"
            >
              <span>Add a listing</span>
              <span className="text-xl leading-none" aria-hidden="true">+</span>
            </button>
          ) : (
            <AddPropertyForm
              comparisonId={comparisonId}
              onAdded={handleAdded}
              onCollapse={hasResults ? () => setAddFormOpen(false) : undefined}
            />
          )}
        </div>
      )}

      {actionError && <p role="alert" className="mb-4 rounded-xl border-2 border-coral bg-white px-4 py-3 text-sm font-semibold text-coral">{actionError}</p>}
      <div className="flex items-center gap-4">
        <RLButton disabled={!canContinue || returningToResults} onClick={handlePrimaryAction}>
          {returningToResults ? 'Updating comparison…' : hasResults && listingsDirty ? 'Save & update results' : hasResults ? 'Back to results' : 'Continue'}
        </RLButton>
        <p className="text-sm text-ink/60">
          {properties.length}/{copy.max} added
          {continueRequirements.length > 0 ? ` — ${continueRequirements.join(' and ')}` : ''}
        </p>
      </div>
      </div>
    </main>
  );
}
