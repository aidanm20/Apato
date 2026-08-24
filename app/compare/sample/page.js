import PropertyCard from '@/components/results/PropertyCard';
import CostComparison from '@/components/results/CostComparison';
import PriorityFit from '@/components/results/PriorityFit';
import OpenQuestions from '@/components/results/OpenQuestions';
import IconBadge from '@/components/IconBadge';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import RaeSays from '@/components/RaeSays';
import { sampleComparison } from '@/lib/sampleComparison';
import { buildResultsInsights } from '@/lib/resultsInsights';

export default function SampleComparisonPage() {
  const winner = sampleComparison.properties.reduce(
    (best, property) => (
      !best || sampleComparison.scoresByPropertyId[property.id].overall_score
        > sampleComparison.scoresByPropertyId[best.id].overall_score
        ? property
        : best
    ),
    null,
  );
  const insights = buildResultsInsights({
    properties: sampleComparison.properties,
    profile: sampleComparison.profile,
    scoresByPropertyId: sampleComparison.scoresByPropertyId,
    costLineItemsByPropertyId: sampleComparison.costLineItemsByPropertyId,
    costSummaryByPropertyId: sampleComparison.costSummaryByPropertyId,
    commuteByPropertyId: sampleComparison.commuteByPropertyId,
  });
  const topQuestionsByPropertyId = Object.fromEntries(
    Object.entries(sampleComparison.questionsByPropertyId).map(([propertyId, questions]) => [
      propertyId,
      questions.slice(0, 1),
    ]),
  );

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
              How these three listings compare
            </h1>
            <p className="text-ink/70">
              Illustrative data for one renter. The fit scores reflect their priorities, not overall property quality.
            </p>
          </div>
          <RLButton href="/compare/new">Compare my listings</RLButton>
        </header>

        <section className="rounded-2xl border-2 border-ink bg-cream-raised p-5 shadow-[var(--shadow-sticker-sm)]">
          <p className="font-display font-bold mb-3">What matters in this sample</p>
          <div className="flex flex-wrap gap-2">
            {sampleComparison.profileSummary.map((item) => (
              <span key={item} className="rounded-full bg-cream border-2 border-ink/20 px-3 py-1 text-xs font-semibold">
                {item}
              </span>
            ))}
          </div>
        </section>

        <section>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-ink/45">Rae&rsquo;s take</p>
          <RaeSays wide>
            <strong>{sampleComparison.results_take.headline}</strong>{' '}
            {sampleComparison.results_take.sentences.map((sentence) => sentence.text).join(' ')}
          </RaeSays>
        </section>

        <section>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            {sampleComparison.properties.map((property, index) => (
              <PropertyCard
                key={property.id}
                comparisonId="sample"
                property={property}
                index={index}
                profile={sampleComparison.profile}
                costLineItems={sampleComparison.costLineItemsByPropertyId[property.id]}
                costSummary={sampleComparison.costSummaryByPropertyId[property.id]}
                score={sampleComparison.scoresByPropertyId[property.id]}
                isBestFit={property.id === winner?.id}
                rank={insights.ranking.find((item) => item.propertyId === property.id)?.rank}
                readOnly
              />
            ))}
          </div>
        </section>

        {winner && (
          <section className="bg-cream-raised border-2 border-ink rounded-2xl p-5">
            <div className="flex items-center gap-2.5 mb-4">
              <IconBadge icon="match" color="signal" size={30} />
              <h2 className="font-display font-bold text-lg">Why {winner.label} leads</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-ink/50 mb-1">Best commute</p>
                <p className="font-display font-bold text-lg">11 min</p>
                <p className="text-sm text-ink/60">to Downtown Crossing</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-ink/50 mb-1">Fits the budget</p>
                <p className="font-display font-bold text-lg">{winner.monthlyEstimateRange}/mo</p>
                <p className="text-sm text-ink/60">including estimated utilities</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-ink/50 mb-1">Main tradeoff</p>
                <p className="font-display font-bold text-lg">290 sq ft</p>
                <p className="text-sm text-ink/60">the smallest option</p>
              </div>
            </div>
          </section>
        )}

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

        <OpenQuestions
          properties={sampleComparison.properties}
          profile={sampleComparison.profile}
          questionsByPropertyId={topQuestionsByPropertyId}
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
