'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import PropertyCard from '@/components/results/PropertyCard';
import CostComparison from '@/components/results/CostComparison';
import PriorityFit from '@/components/results/PriorityFit';
import LifestyleFit from '@/components/results/LifestyleFit';
import VibeFit from '@/components/results/VibeFit';
import OpenQuestions from '@/components/results/OpenQuestions';
import AIAgentPanel from '@/components/results/AIAgentPanel';
import ExploreMode from '@/components/results/ExploreMode';
import ProfileEditor from '@/components/ProfileEditor';
import StepNav from '@/components/StepNav';
import RaeSays from '@/components/RaeSays';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import { furthestStepIndex } from '@/lib/steps';

export default function ResultsPage() {
  const { id } = useParams();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [scenario, setScenario] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/comparisons/${id}/results`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    setData(json);
  }, [id]);

  useEffect(() => {
    let active = true;
    fetch(`/api/comparisons/${id}/results`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [id]);

  async function handleGenerate() {
    setGenerating(true);
    setError('');
    setScenario(null);
    try {
      const res = await fetch(`/api/comparisons/${id}/generate`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  async function handleRecalculated() {
    setScenario(null);
    await load();
  }

  async function handleProfileSave(payload) {
    const profileResponse = await fetch(`/api/comparisons/${id}/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const profileData = await profileResponse.json();
    if (!profileResponse.ok) throw new Error(profileData.error || 'Could not save your priorities.');

    setData((current) => current ? { ...current, profile: profileData.profile } : current);
    setGenerating(true);
    setScenario(null);
    try {
      const generateResponse = await fetch(`/api/comparisons/${id}/generate`, { method: 'POST' });
      const generateData = await generateResponse.json();
      if (!generateResponse.ok) throw new Error(generateData.error || 'Could not refresh the results.');
      await load();
    } finally {
      setGenerating(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen px-6 py-10 max-w-5xl mx-auto">
        <StepNav comparisonId={id} currentIndex={2} furthestIndex={2} />
        <div className="flex items-center justify-center gap-2 bg-cream-raised border-2 border-ink rounded-full px-5 py-3 max-w-sm mx-auto">
          <span className="w-1.5 h-1.5 rounded-full bg-ink/50 animate-pulse [animation-delay:-0.3s]" />
          <span className="w-1.5 h-1.5 rounded-full bg-ink/50 animate-pulse [animation-delay:-0.15s]" />
          <span className="w-1.5 h-1.5 rounded-full bg-ink/50 animate-pulse" />
          <span className="text-sm font-semibold text-ink ml-1">Loading your results…</span>
        </div>
      </main>
    );
  }
  if (error) {
    return (
      <main className="min-h-screen px-6 py-10 max-w-5xl mx-auto">
        <StepNav comparisonId={id} currentIndex={2} furthestIndex={2} />
        <div className="max-w-sm text-center bg-cream-raised border-2 border-coral rounded-2xl p-5">
          <p className="text-sm font-bold text-coral mb-1">Couldn&rsquo;t load your results</p>
          <p className="text-sm text-ink/70">{error}</p>
        </div>
      </main>
    );
  }
  if (!data) return null;

  const hasScores = Object.keys(data.scoresByPropertyId ?? {}).length > 0;

  if (!hasScores) {
    const pendingSingle = (data.properties ?? []).length === 1;
    return (
      <main className="relative min-h-screen overflow-hidden">
        <Blob top="8%" left="86%" color="iris" size={300} opacity={0.5} />
        <Blob top="90%" left="10%" color="coral" size={260} shape={1} opacity={0.45} />
        <Blob top="20%" left="6%" color="zest" size={200} shape={2} opacity={0.28} />
        <Blob top="65%" left="80%" color="signal" size={180} shape={3} opacity={0.22} />
        <div className="relative px-6 py-10 max-w-xl mx-auto text-center">
        <StepNav comparisonId={id} currentIndex={2} furthestIndex={furthestStepIndex(data.comparison.status)} />
        <div className="inline-block mb-6 text-left">
          <RaeSays>Ready when you are.</RaeSays>
        </div>
        <h1 className="font-display font-extrabold text-3xl mb-2">
          {pendingSingle ? 'Ready to Generate Your Evaluation' : 'Ready to Generate Your Comparison'}
        </h1>
        <p className="text-ink/70 mb-6">
          We&rsquo;ll estimate costs, commute, nearby amenities, and a fit score for each listing based on
          what you told us.
        </p>
        <div className="mb-6">
          <PriorityProfilePanel
            open={profileOpen}
            onToggle={() => setProfileOpen((open) => !open)}
            profile={data.profile}
            onSave={handleProfileSave}
            onEditAnswers={() => router.push(`/compare/${id}/chat?edit=priorities`)}
          />
        </div>
        <RLButton onClick={handleGenerate} disabled={generating} size="lg">
          {generating ? 'Generating...' : pendingSingle ? 'Generate Evaluation' : 'Generate Comparison'}
        </RLButton>
        </div>
      </main>
    );
  }

  const activeCostLineItems = scenario?.costLineItemsByPropertyId ?? data.costLineItemsByPropertyId;
  const activeCostSummary = scenario?.costSummaryByPropertyId ?? data.costSummaryByPropertyId;
  const activeScores = scenario?.scores ?? data.scoresByPropertyId;
  const activeCommute = scenario?.commuteByPropertyId ?? data.commuteByPropertyId;
  const baseDims = data.scoresByPropertyId[data.properties[0]?.id]?.dimension_scores;

  const maxMonthly = Math.max(1, ...data.properties.map((p) => activeCostSummary[p.id]?.monthlyMax ?? 0));

  const isSingle = data.properties.length === 1;
  // 2 or 3 properties both get a clean grid — never assume 3.
  const cardGridCols = isSingle ? 'max-w-md mx-auto' : data.properties.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2';

  // The one property actually worth calling out as "best fit" — by real
  // score, not array position. Only meaningful when there's something to
  // compare against.
  const bestPropertyId = !isSingle
    ? data.properties.reduce((best, p) => {
        const s = activeScores[p.id]?.overall_score;
        if (s == null) return best;
        const bestScore = best ? activeScores[best.id]?.overall_score : -Infinity;
        return s > bestScore ? p : best;
      }, null)?.id
    : null;

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="6%" left="88%" color="iris" size={340} opacity={0.45} />
      <Blob top="92%" left="9%" color="zest" size={300} shape={1} opacity={0.38} />
      <Blob top="18%" left="5%" color="coral" size={220} shape={2} opacity={0.25} />
      <Blob top="70%" left="80%" color="signal" size={200} shape={3} opacity={0.22} />
      <div className="relative px-6 py-10 max-w-5xl mx-auto space-y-12">
      <StepNav comparisonId={id} currentIndex={2} furthestIndex={furthestStepIndex(data.comparison.status)} />
      <div>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <h1 className="font-display font-extrabold text-3xl">
            {isSingle ? (
              'Your Evaluation'
            ) : (
              <>Your <span className="rl-underline">top matches</span></>
            )}
          </h1>
          <div className="flex items-start gap-2 flex-wrap">
            {isSingle && (
              <Link
                href={`/compare/new?mode=compare&caseId=${id}`}
                className="text-sm font-semibold border-2 border-ink px-3 py-1.5 rounded-full hover:bg-cream-raised"
              >
                Add Another Listing
              </Link>
            )}
            <button
              type="button"
              disabled
              title="Coming soon"
              className="text-sm font-semibold border-2 border-ink/20 text-ink/40 px-3 py-1.5 rounded-full cursor-not-allowed"
            >
              Find Similar Options
            </button>
            <ExploreMode
              comparisonId={id}
              baseProfile={data.profile}
              baseDims={baseDims}
              onResult={setScenario}
              onExitPreview={() => setScenario(null)}
            />
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="text-sm font-semibold border-2 border-ink px-3 py-1.5 rounded-full hover:bg-cream-raised disabled:opacity-50"
            >
              {generating ? 'Refreshing...' : isSingle ? 'Refresh Evaluation' : 'Refresh Comparison'}
            </button>
          </div>
        </div>
      </div>

      <PriorityProfilePanel
        open={profileOpen}
        onToggle={() => setProfileOpen((open) => !open)}
        profile={data.profile}
        onSave={handleProfileSave}
        onEditAnswers={() => router.push(`/compare/${id}/chat?edit=priorities`)}
      />

      <section>
        <div className={`grid grid-cols-1 ${cardGridCols} gap-4`}>
          {data.properties.map((property, i) => (
            <PropertyCard
              key={property.id}
              comparisonId={id}
              property={property}
              index={i}
              profile={data.profile}
              costLineItems={activeCostLineItems[property.id]}
              costSummary={activeCostSummary[property.id]}
              score={activeScores[property.id]}
              decisionStatus={data.decisionStatusByPropertyId?.[property.id]}
              isBestFit={property.id === bestPropertyId}
              onDecisionChanged={load}
            />
          ))}
        </div>
      </section>

      <CostComparison
        comparisonId={id}
        properties={data.properties}
        costLineItemsByPropertyId={activeCostLineItems}
        maxMonthly={maxMonthly}
        onUtilitiesUpdated={handleGenerate}
      />

      <PriorityFit properties={data.properties} scoresByPropertyId={activeScores} />

      <VibeFit
        properties={data.properties}
        profile={data.profile}
        amenitiesByPropertyId={data.amenitiesByPropertyId}
        scoresByPropertyId={data.scoresByPropertyId}
      />

      <LifestyleFit
        comparisonId={id}
        properties={data.properties}
        profile={data.profile}
        commuteByPropertyId={activeCommute}
      />

      <OpenQuestions
        comparisonId={id}
        properties={data.properties}
        questionsByPropertyId={data.questionsByPropertyId}
        onQuestionsChanged={handleRecalculated}
      />

      <AIAgentPanel comparisonId={id} />
      </div>
    </main>
  );
}

function PriorityProfilePanel({ open, onToggle, profile, onSave, onEditAnswers }) {
  return (
    <section className="text-left">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-4 rounded-2xl border-2 border-ink bg-cream-raised px-5 py-4 text-left shadow-[var(--shadow-sticker-sm)]"
      >
        <span>
          <span className="block font-display font-bold">Priority Profile</span>
          <span className="block text-sm text-ink/60">See or adjust what Rae is using for this result.</span>
        </span>
        <span className="text-sm font-bold text-signal">{open ? 'Hide' : 'View & edit'}</span>
      </button>

      {open && (
        <div className="mt-4 rounded-2xl border-2 border-ink/20 bg-cream/70 p-4">
          <ProfileEditor
            profile={profile}
            onSave={onSave}
            onKeepTalking={onEditAnswers}
            embedded
          />
        </div>
      )}
    </section>
  );
}
