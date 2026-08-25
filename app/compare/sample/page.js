'use client';

import PropertyCard from '@/components/results/PropertyCard';
import CostComparison from '@/components/results/CostComparison';
import PriorityFit from '@/components/results/PriorityFit';
import LifestyleFit from '@/components/results/LifestyleFit';
import VibeFit from '@/components/results/VibeFit';
import OpenQuestions from '@/components/results/OpenQuestions';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import RaeSays from '@/components/RaeSays';
import { sampleComparison } from '@/lib/sampleComparison';
import { buildResultsInsights } from '@/lib/resultsInsights';
import { resultCardSummary } from '@/lib/resultCardSummary';

export default function SampleComparisonPage() {
  const insights = buildResultsInsights({
    properties: sampleComparison.properties,
    profile: sampleComparison.profile,
    scoresByPropertyId: sampleComparison.scoresByPropertyId,
    costLineItemsByPropertyId: sampleComparison.costLineItemsByPropertyId,
    costSummaryByPropertyId: sampleComparison.costSummaryByPropertyId,
    commuteByPropertyId: sampleComparison.commuteByPropertyId,
  });
  const rankByPropertyId = Object.fromEntries(insights.ranking.map((item) => [item.propertyId, item.rank]));
  const take = insights.deterministicTake;

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="6%" left="88%" color="iris" size={340} opacity={0.45} />
      <Blob top="92%" left="9%" color="zest" size={300} shape={1} opacity={0.38} />
      <Blob top="35%" left="4%" color="coral" size={200} shape={2} opacity={0.2} />

      <div className="relative px-6 py-10 max-w-5xl mx-auto space-y-10">
        <header className="flex items-start justify-between gap-6 flex-wrap">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-ink/60 mb-1">Sample comparison &middot; Boston</p>
            <h1 className="font-display font-extrabold text-3xl mb-2">
              See how they compare
            </h1>
            <p className="text-ink/70">
              A read-only example using the same result logic as a real shortlist. Scores reflect this renter&rsquo;s priorities, not overall property quality.
            </p>
          </div>
          <RLButton href="/compare/new">Compare my listings</RLButton>
        </header>

        <section className="rounded-2xl border-2 border-ink bg-cream-raised p-5 shadow-[var(--shadow-sticker-sm)]">
          <p className="font-display font-bold mb-1">What matters in this sample</p>
          <p className="text-sm leading-relaxed text-ink/65">
            A maximum monthly cost of $2,900, a short transit commute to Downtown Crossing, air conditioning, a cat-friendly home, and easy access to parks and caf&eacute;s.
          </p>
        </section>

        <section>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-ink/45">Rae&rsquo;s take</p>
          <RaeSays wide>
            <strong>{take.headline}</strong>{take.sentences?.length ? ` ${take.sentences.map((sentence) => sentence.text).join(' ')}` : ''}
          </RaeSays>
        </section>

        <section>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            {sampleComparison.properties.map((property, index) => {
              const rank = rankByPropertyId[property.id];
              const summary = resultCardSummary(
                insights,
                property.id,
                sampleComparison.properties,
                sampleComparison.costSummaryByPropertyId,
                sampleComparison.commuteByPropertyId,
              );
              return (
                <PropertyCard
                  key={property.id}
                  property={property}
                  index={index}
                  costLineItems={sampleComparison.costLineItemsByPropertyId[property.id]}
                  costSummary={sampleComparison.costSummaryByPropertyId[property.id]}
                  score={sampleComparison.scoresByPropertyId[property.id]}
                  commute={sampleComparison.commuteByPropertyId[property.id]}
                  isBestFit={!insights.isTopTie && rank === 1}
                  isTopTie={Boolean(insights.isTopTie && insights.tieGroup.includes(property.id))}
                  rank={rank}
                  summaryStrength={summary.strength}
                  summaryTradeoff={summary.tradeoff}
                  summaryUnknown={summary.unknown}
                  onSeeWhy={() => document.getElementById('priority-fit')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                />
              );
            })}
          </div>
        </section>

        <PriorityFit
          properties={sampleComparison.properties}
          insights={insights}
        />

        <CostComparison
          properties={sampleComparison.properties}
          costLineItemsByPropertyId={sampleComparison.costLineItemsByPropertyId}
          costSummaryByPropertyId={sampleComparison.costSummaryByPropertyId}
          insights={insights}
          readOnly
        />

        <LifestyleFit
          comparisonId="sample"
          properties={sampleComparison.properties}
          profile={sampleComparison.profile}
          commuteByPropertyId={sampleComparison.commuteByPropertyId}
          readOnly
        />

        <VibeFit
          properties={sampleComparison.properties}
          profile={sampleComparison.profile}
          amenitiesByPropertyId={sampleComparison.amenitiesByPropertyId}
          scoresByPropertyId={sampleComparison.scoresByPropertyId}
        />

        <OpenQuestions
          properties={sampleComparison.properties}
          profile={sampleComparison.profile}
          questionsByPropertyId={sampleComparison.questionsByPropertyId}
          insights={insights}
          readOnly
        />

        <div className="text-center border-t-2 border-ink/15 pt-10">
          <h2 className="font-display font-extrabold text-2xl mb-2">Compare your own shortlist</h2>
          <p className="text-ink/65 mb-5">Add a few listings and tell Rae what matters to you.</p>
          <RLButton href="/compare/new" size="lg">Get started</RLButton>
        </div>
      </div>
    </main>
  );
}
