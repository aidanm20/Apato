'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import MustHaves from '@/components/results/MustHaves';
import CostReality from '@/components/results/CostReality';
import PriorityFit from '@/components/results/PriorityFit';
import LifestyleFit from '@/components/results/LifestyleFit';
import QuestionsPanel from '@/components/results/QuestionsPanel';
import AIAgentPanel from '@/components/results/AIAgentPanel';
import ExploreMode from '@/components/results/ExploreMode';
import DecisionStatus from '@/components/results/DecisionStatus';

export default function ResultsPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [scenario, setScenario] = useState(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/comparisons/${id}/results`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    setData(json);
  }, [id]);

  useEffect(() => {
    setLoading(true);
    load()
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [load]);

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

  if (loading) return <main className="p-8">Loading...</main>;
  if (error) return <main className="p-8 text-red-600">{error}</main>;
  if (!data) return null;

  const hasScores = Object.keys(data.scoresByPropertyId ?? {}).length > 0;

  if (!hasScores) {
    return (
      <main className="min-h-screen px-6 py-10 max-w-xl mx-auto text-center">
        <h1 className="text-2xl font-bold mb-2">Ready to Generate Your Comparison</h1>
        <p className="text-gray-600 mb-6">
          We&rsquo;ll estimate costs, commute, nearby amenities, and a fit score for each property based on
          what you told us.
        </p>
        <button
          onClick={handleGenerate}
          disabled={generating}
          className="bg-black text-white px-6 py-3 rounded-lg font-medium hover:bg-gray-800 disabled:opacity-50"
        >
          {generating ? 'Generating...' : 'Generate Comparison'}
        </button>
      </main>
    );
  }

  const activeCostLineItems = scenario?.costLineItemsByPropertyId ?? data.costLineItemsByPropertyId;
  const activeCostSummary = scenario?.costSummaryByPropertyId ?? data.costSummaryByPropertyId;
  const activeScores = scenario?.scores ?? data.scoresByPropertyId;
  const activeCommute = scenario?.commuteByPropertyId ?? data.commuteByPropertyId;
  const baseDims = data.scoresByPropertyId[data.properties[0]?.id]?.dimension_scores;

  return (
    <main className="min-h-screen px-6 py-10 max-w-5xl mx-auto space-y-12">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-bold">Your Comparison</h1>
        <div className="flex items-start gap-2">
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
            className="text-sm border border-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-50 disabled:opacity-50"
          >
            {generating ? 'Refreshing...' : 'Refresh Comparison'}
          </button>
        </div>
      </div>

      <DecisionStatus
        comparisonId={id}
        properties={data.properties}
        decisionStatusByPropertyId={data.decisionStatusByPropertyId}
        onChanged={load}
      />

      <MustHaves properties={data.properties} profile={data.profile} />

      <CostReality
        properties={data.properties}
        costLineItemsByPropertyId={activeCostLineItems}
        costSummaryByPropertyId={activeCostSummary}
      />

      <PriorityFit properties={data.properties} scoresByPropertyId={activeScores} />

      <LifestyleFit
        properties={data.properties}
        profile={data.profile}
        amenitiesByPropertyId={data.amenitiesByPropertyId}
        commuteByPropertyId={activeCommute}
      />

      <QuestionsPanel
        comparisonId={id}
        properties={data.properties}
        questionsByPropertyId={data.questionsByPropertyId}
        onRecalculated={handleRecalculated}
      />

      <AIAgentPanel comparisonId={id} />
    </main>
  );
}
