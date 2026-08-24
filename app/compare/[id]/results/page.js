'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import PropertyCard from '@/components/results/PropertyCard';
import CostComparison from '@/components/results/CostComparison';
import PriorityFit from '@/components/results/PriorityFit';
import LifestyleFit from '@/components/results/LifestyleFit';
import VibeFit from '@/components/results/VibeFit';
import OpenQuestions from '@/components/results/OpenQuestions';
import AIAgentPanel from '@/components/results/AIAgentPanel';
import StepNav from '@/components/StepNav';
import RaeSays from '@/components/RaeSays';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';
import { furthestStepIndex } from '@/lib/steps';
import { resultsVersion } from '@/lib/resultsInsights';
import { propertyLabel } from '@/lib/propertyLabel';

function normalizePreviewScores(scores, baseScores) {
  return Object.fromEntries(Object.entries(scores ?? {}).map(([propertyId, score]) => [propertyId, {
    ...baseScores?.[propertyId],
    ...score,
    dimension_scores: score.dimension_scores ?? score.dims ?? {},
    vibe_fit: baseScores?.[propertyId]?.vibe_fit,
    computed_at: baseScores?.[propertyId]?.computed_at,
  }]));
}

function reliableCommutes(profile, commuteByPropertyId) {
  if (profile?.commute_mode !== 'transit') return commuteByPropertyId ?? {};
  return Object.fromEntries(Object.entries(commuteByPropertyId ?? {}).filter(([, commute]) => (
    commute.mode === 'transit_google' || commute.provider === 'google_routes'
  )));
}

function rowSummary(row, propertyId, tradeoff = false) {
  if (!row) return null;
  if (tradeoff) {
    if (row.id === 'monthly_affordability') return 'The trade-off is a higher monthly cost.';
    if (row.id === 'commute') return 'The trade-off is a longer commute.';
    if (row.id === 'movein_affordability') return 'The trade-off is a higher move-in cost.';
    if (row.id === 'space') return 'The trade-off is less space.';
    if (row.id === 'day_to_day') return 'The trade-off is a weaker lifestyle fit.';
    return `The trade-off is a weaker fit for ${row.label.toLowerCase()}.`;
  }
  if (row.id === 'monthly_affordability') return 'This option wins on lower monthly costs.';
  if (row.id === 'commute') return 'This option wins on a shorter commute.';
  if (row.id === 'movein_affordability') return 'This option wins on lower move-in costs.';
  if (row.id === 'space') return 'This option gives you more space.';
  if (row.id === 'day_to_day') return 'This option fits your lifestyle better.';
  return `This option is stronger on ${row.label.toLowerCase()}.`;
}

function cardSummary(insights, propertyId, properties, costSummaries, commutes) {
  const decisive = insights?.matchups?.filter((row) => row.status === 'winner' && row.winnerIds.length === 1) ?? [];
  const strength = decisive
    .filter((row) => row.winnerIds[0] === propertyId)
    .sort((left, right) => Math.abs(right.impactsByPropertyId?.[propertyId] ?? 0) - Math.abs(left.impactsByPropertyId?.[propertyId] ?? 0))[0];
  const relativeTradeoff = decisive
    .filter((row) => row.winnerIds[0] !== propertyId)
    .sort((left, right) => (left.impactsByPropertyId?.[propertyId] ?? 0) - (right.impactsByPropertyId?.[propertyId] ?? 0))[0];
  const uncertainty = insights?.keyUncertainties?.find((item) => item.propertyId === propertyId);
  let tradeoff = relativeTradeoff ? rowSummary(relativeTradeoff, propertyId, true) : null;
  if (!tradeoff) {
    const currentMonthly = Number(costSummaries?.[propertyId]?.monthlyMin);
    const monthlyValues = properties.map((property) => Number(costSummaries?.[property.id]?.monthlyMin)).filter(Number.isFinite);
    const cheapest = monthlyValues.length ? Math.min(...monthlyValues) : null;
    if (Number.isFinite(currentMonthly) && cheapest != null && currentMonthly - cheapest > 25) {
      tradeoff = currentMonthly - cheapest <= 100
        ? 'The trade-off is a slightly higher monthly cost.'
        : 'The trade-off is a higher monthly cost.';
    }
  }
  if (!tradeoff) {
    const duration = Number(commutes?.[propertyId]?.duration_minutes ?? commutes?.[propertyId]?.durationMinutes);
    const durations = properties.map((property) => Number(commutes?.[property.id]?.duration_minutes ?? commutes?.[property.id]?.durationMinutes)).filter(Number.isFinite);
    const shortest = durations.length ? Math.min(...durations) : null;
    if (Number.isFinite(duration) && shortest != null && duration - shortest > 3) tradeoff = 'The trade-off is a longer commute.';
  }
  return {
    strength: strength ? rowSummary(strength, propertyId) : null,
    tradeoff,
    unknown: uncertainty?.label ?? null,
  };
}

async function fetchResults(comparisonId) {
  const response = await fetch(`/api/comparisons/${comparisonId}/results`);
  const json = await response.json();
  if (!response.ok) throw new Error(json.error);
  return json;
}

function revealFor(json, comparisonId) {
  const scoreVersion = resultsVersion(json?.scoresByPropertyId ?? {});
  const key = `rentwise:results-reveal:${comparisonId}:${scoreVersion}`;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { key, play: !reduced && !sessionStorage.getItem(key) };
}

function RaeTake({ take, animate }) {
  if (!take) return null;
  return (
    <section className={animate ? 'results-top-reveal' : ''}>
      <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-ink/45">Rae&rsquo;s take</p>
      <RaeSays wide>
        <strong>{take.headline}</strong>{take.sentences?.length ? ` ${take.sentences.map((sentence) => sentence.text).join(' ')}` : ''}
      </RaeSays>
    </section>
  );
}

export default function ResultsPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewPreference, setPreviewPreference] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [editingUtilities, setEditingUtilities] = useState(null);
  const [playReveal, setPlayReveal] = useState(false);
  const [upgradeRetry, setUpgradeRetry] = useState(0);
  const [upgradingScores, setUpgradingScores] = useState(false);
  const upgradeStartedRef = useRef(false);

  const load = useCallback(async () => {
    const json = await fetchResults(id);
    setPlayReveal(revealFor(json, id).play);
    setData(json);
    setPreview(null);
    setPreviewPreference(null);
    return json;
  }, [id]);

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      try {
        const json = await fetchResults(id);
        if (active) {
          setPlayReveal(revealFor(json, id).play);
          setData(json);
        }
      } catch (error) {
        if (active) setLoadError(error.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadInitial();
    return () => { active = false; };
  }, [id]);

  const baseScores = useMemo(() => data?.scoresByPropertyId ?? {}, [data?.scoresByPropertyId]);
  const activeScores = useMemo(() => preview
    ? normalizePreviewScores(preview.scores, baseScores)
    : baseScores, [preview, baseScores]);
  const activeCosts = useMemo(() => preview?.costLineItemsByPropertyId ?? data?.costLineItemsByPropertyId ?? {}, [preview, data]);
  const activeCostSummary = useMemo(() => preview?.costSummaryByPropertyId ?? data?.costSummaryByPropertyId ?? {}, [preview, data]);
  const activeCommute = reliableCommutes(data?.profile, preview?.commuteByPropertyId ?? data?.commuteByPropertyId);
  const insights = preview?.insights ?? data?.insights;

  useEffect(() => {
    if (!data?.needsScoringUpgrade || upgradeStartedRef.current) return;
    upgradeStartedRef.current = true;
    queueMicrotask(() => {
      setUpgradingScores(true);
      setActionError('');
      fetch(`/api/comparisons/${id}/generate`, { method: 'POST' })
        .then(async (response) => {
          const json = await response.json();
          if (!response.ok) throw new Error(json.error || 'Could not update this comparison to the new scoring model.');
          return load();
        })
        .catch((error) => setActionError(`Scoring update failed: ${error.message}`))
        .finally(() => setUpgradingScores(false));
    });
  }, [data?.needsScoringUpgrade, id, load, upgradeRetry]);

  const hasScores = Object.keys(baseScores).length > 0;
  const version = hasScores ? `${id}:${resultsVersion(baseScores)}` : null;
  const revealStorageKey = version ? `rentwise:results-reveal:${version}` : null;

  useEffect(() => {
    if (!playReveal || (data?.properties?.length ?? 0) > 1 || !revealStorageKey) return undefined;
    const timer = setTimeout(() => {
      sessionStorage.setItem(revealStorageKey, 'done');
      setPlayReveal(false);
    }, 700);
    return () => clearTimeout(timer);
  }, [playReveal, data?.properties?.length, revealStorageKey]);

  const finishReveal = useCallback(() => {
    if (!revealStorageKey) return;
    sessionStorage.setItem(revealStorageKey, 'done');
    setPlayReveal(false);
  }, [revealStorageKey]);

  async function handleGenerate() {
    setGenerating(true);
    setActionError('');
    try {
      const response = await fetch(`/api/comparisons/${id}/generate`, { method: 'POST' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error);
      await load();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setGenerating(false);
    }
  }

  async function saveProfileAndGenerate(payload) {
    const profileResponse = await fetch(`/api/comparisons/${id}/profile`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const profileData = await profileResponse.json();
    if (!profileResponse.ok) throw new Error(profileData.error || 'Could not save your priorities.');
    setData((current) => current ? { ...current, profile: profileData.profile } : current);
    const generateResponse = await fetch(`/api/comparisons/${id}/generate`, { method: 'POST' });
    const generateData = await generateResponse.json();
    if (!generateResponse.ok) throw new Error(generateData.error || 'Could not refresh the results.');
    await load();
  }

  function pairwiseFor(preferred) {
    const next = {
      id: 'monthly_rent_vs_commute',
      left: 'monthly_rent',
      right: 'commute',
      preferred,
      tolerance: null,
      source: 'results_tradeoff',
      evidence_text: preferred === 'commute' ? 'Shorter commute matters more' : 'Lower monthly cost matters more',
    };
    return [...(data?.profile?.pairwise_preferences ?? []).filter((item) => item.id !== next.id), next];
  }

  async function handlePreviewTradeoff(preferred) {
    setPreviewing(true);
    setActionError('');
    try {
      const response = await fetch(`/api/comparisons/${id}/scenarios/preview`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ overrides: { pairwise_preferences: pairwiseFor(preferred) } }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Could not preview that choice.');
      setPreview(json);
      setPreviewPreference(preferred);
    } catch (error) {
      setPreview(null);
      setPreviewPreference(null);
      setActionError(error.message);
    } finally {
      setPreviewing(false);
    }
  }

  async function handleApplyPreview() {
    if (!previewPreference) return;
    setApplying(true);
    setActionError('');
    try {
      await saveProfileAndGenerate({ pairwise_preferences: pairwiseFor(previewPreference) });
    } catch (error) {
      setPreview(null);
      setPreviewPreference(null);
      setActionError(error.message);
    } finally {
      setApplying(false);
    }
  }

  function editUtilities(propertyId) {
    setEditingUtilities(propertyId);
    document.getElementById('cost-comparison')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (loading) return (
    <main className="min-h-screen px-6 py-10 max-w-5xl mx-auto">
      <StepNav comparisonId={id} currentIndex={2} furthestIndex={2} prioritiesComplete />
      <div className="mx-auto flex max-w-sm items-center justify-center gap-2 rounded-full border-2 border-ink bg-cream-raised px-5 py-3">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink/50" /><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink/50" />
        <span className="text-sm font-semibold">Loading your results…</span>
      </div>
    </main>
  );

  if (loadError) return <main className="min-h-screen px-6 py-10 max-w-5xl mx-auto"><p className="rounded-2xl border-2 border-coral bg-white p-5 text-coral">{loadError}</p></main>;
  if (!data) return null;

  if (!hasScores) {
    const pendingSingle = data.properties.length === 1;
    return (
      <main className="relative min-h-screen overflow-hidden">
        <Blob top="8%" left="86%" color="iris" size={300} opacity={0.5} />
        <div className="relative px-6 py-10 max-w-xl mx-auto text-center">
          <StepNav comparisonId={id} currentIndex={2} furthestIndex={furthestStepIndex(data.comparison.status)} prioritiesComplete={['profile_confirmed', 'generated'].includes(data.comparison.status)} />
          <div className="inline-block mb-6 text-left"><RaeSays>Ready when you are.</RaeSays></div>
          <h1 className="font-display font-extrabold text-3xl mb-2">{pendingSingle ? 'Ready to Generate Your Evaluation' : 'Ready to Generate Your Comparison'}</h1>
          <p className="text-ink/70 mb-6">We&rsquo;ll estimate costs, commute, nearby amenities, and fit based on what you told us.</p>
          <RLButton onClick={handleGenerate} disabled={generating} size="lg">{generating ? 'Generating…' : pendingSingle ? 'Generate Evaluation' : 'Generate Comparison'}</RLButton>
          {actionError && <p className="mt-3 text-sm font-semibold text-coral">{actionError}</p>}
        </div>
      </main>
    );
  }

  const isSingle = data.properties.length === 1;
  const cardGridCols = isSingle ? 'max-w-md mx-auto' : data.properties.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2';
  const suppressCrowns = Boolean(data.needsScoringUpgrade || upgradingScores);
  const rankByPropertyId = Object.fromEntries((insights?.ranking ?? []).map((item) => [item.propertyId, item.rank]));
  const alphabeticalProperties = [...data.properties].sort((left, right) => (
    propertyLabel(left, '').localeCompare(propertyLabel(right, ''), undefined, { sensitivity: 'base' })
  ));
  const take = insights?.isTopTie ? insights.deterministicTake : preview ? insights?.deterministicTake : data.comparison.results_take ?? insights?.deterministicTake;

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="6%" left="88%" color="iris" size={340} opacity={0.45} />
      <Blob top="92%" left="9%" color="zest" size={300} shape={1} opacity={0.38} />
      <Blob top="18%" left="5%" color="coral" size={220} shape={2} opacity={0.25} />
      <div className="relative px-6 py-10 max-w-5xl mx-auto space-y-12">
        <StepNav comparisonId={id} currentIndex={2} furthestIndex={furthestStepIndex(data.comparison.status)} prioritiesComplete />
        <header>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <h1 className="font-display font-extrabold text-3xl">{isSingle ? 'Your evaluation' : <>Your <HandDrawnUnderline variant={2}>top matches</HandDrawnUnderline></>}</h1>
            <div className="flex items-center gap-2">
              <Link href={`/compare/${id}/priorities`} className="text-sm font-semibold text-ink/60 px-2 py-1.5 hover:text-ink hover:underline">Edit priorities</Link>
              <details className="relative">
                <summary className="list-none cursor-pointer w-9 h-9 rounded-full border-2 border-ink grid place-items-center font-extrabold [&::-webkit-details-marker]:hidden" aria-label="More comparison actions">•••</summary>
                <div className="absolute right-0 top-11 z-20 w-44 rounded-xl border-2 border-ink bg-cream-raised p-1.5 shadow-[var(--shadow-sticker-sm)]">
                  <Link href={`/compare/${id}/listings`} className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-cream">Update listings</Link>
                  <button type="button" onClick={handleGenerate} disabled={generating} className="w-full text-left rounded-lg px-3 py-2 text-sm font-semibold hover:bg-cream disabled:opacity-50">{generating ? 'Re-running…' : 'Re-run comparison'}</button>
                </div>
              </details>
            </div>
          </div>
        </header>

        <RaeTake take={take} animate={playReveal} />

        {suppressCrowns && (
          <div className="rounded-2xl border-2 border-ink bg-zest/30 px-4 py-3 text-sm font-semibold">
            {upgradingScores ? 'Updating this comparison to the unified scoring model…' : 'This result needs a scoring update. Crowns are paused until the update succeeds.'}
            {!upgradingScores && <button type="button" onClick={() => { upgradeStartedRef.current = false; setUpgradeRetry((value) => value + 1); }} className="ml-2 font-bold underline">Retry</button>}
          </div>
        )}

        {previewPreference && (
          <div className="sticky top-3 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-ink bg-white px-4 py-3 shadow-[var(--shadow-sticker-sm)]">
            <p className="text-sm font-bold">Previewing: {previewPreference === 'commute' ? 'shorter commute' : 'lower monthly cost'} matters more</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setPreview(null); setPreviewPreference(null); }} className="rounded-full px-3 py-1.5 text-xs font-bold underline">Reset</button>
              <button type="button" onClick={handleApplyPreview} disabled={applying} className="rounded-full border-2 border-ink bg-zest px-3 py-1.5 text-xs font-bold disabled:opacity-50">{applying ? 'Applying…' : 'Apply to priorities'}</button>
            </div>
          </div>
        )}
        {actionError && <p className="rounded-xl border-2 border-coral bg-white px-4 py-3 text-sm font-semibold text-coral">{actionError}</p>}

        <section>
          <div className={`grid grid-cols-1 ${cardGridCols} gap-4`}>
            {alphabeticalProperties.map((property, displayIndex) => {
              const originalIndex = data.properties.findIndex((item) => item.id === property.id);
              const rank = rankByPropertyId[property.id] ?? null;
              const summary = cardSummary(insights, property.id, data.properties, activeCostSummary, activeCommute);
              return (
                <div key={property.id} className={`${playReveal ? 'results-card-reveal' : ''} h-full transition-all duration-200`} style={playReveal ? { animationDelay: `${300 + displayIndex * 140}ms` } : undefined}>
                  <PropertyCard property={property} index={originalIndex} costLineItems={activeCosts[property.id]} costSummary={activeCostSummary[property.id]} score={activeScores[property.id]} commute={activeCommute[property.id]} isBestFit={!isSingle && !insights?.isTopTie && !suppressCrowns && rank === 1} rank={suppressCrowns ? null : rank} isTopTie={Boolean(insights?.isTopTie && insights.tieGroup?.includes(property.id))} animateScore={playReveal} revealKey={version} scoreDelay={520 + originalIndex * 140} summaryStrength={summary.strength} summaryTradeoff={summary.tradeoff} summaryUnknown={summary.unknown} onSeeWhy={() => document.getElementById('priority-fit')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
                </div>
              );
            })}
          </div>
        </section>

        <PriorityFit properties={data.properties} insights={insights} animate={playReveal} onRevealComplete={finishReveal} />
        <CostComparison comparisonId={id} properties={data.properties} costLineItemsByPropertyId={activeCosts} costSummaryByPropertyId={activeCostSummary} insights={insights} editingPropertyId={editingUtilities} onEditingPropertyChange={setEditingUtilities} onUtilitiesUpdated={handleGenerate} />
        {data.profile?.commute_destination_address && data.profile?.commute_lat != null && data.profile?.commute_lng != null && (
          <LifestyleFit key={`${data.profile.commute_mode ?? ''}:${data.profile.commute_destination_address}`} comparisonId={id} properties={data.properties} profile={data.profile} commuteByPropertyId={activeCommute} />
        )}
        <VibeFit properties={data.properties} profile={data.profile} amenitiesByPropertyId={data.amenitiesByPropertyId} scoresByPropertyId={activeScores} />
        <OpenQuestions comparisonId={id} properties={data.properties} profile={data.profile} questionsByPropertyId={data.questionsByPropertyId} insights={insights} onQuestionsChanged={load} onEditUtilities={editUtilities} onPreviewTradeoff={handlePreviewTradeoff} previewing={previewing} />
        <AIAgentPanel comparisonId={id} />
      </div>
    </main>
  );
}
