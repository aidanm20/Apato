import Link from 'next/link';
import RaeSays from '@/components/RaeSays';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import IconBadge from '@/components/IconBadge';
import PropertyCard from '@/components/results/PropertyCard';
import NewsletterSignup from '@/components/NewsletterSignup';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';
import { sampleComparison } from '@/lib/sampleComparison';
import { buildResultsInsights } from '@/lib/resultsInsights';
import { resultCardSummary } from '@/lib/resultCardSummary';

const HOW_IT_WORKS = [
  { n: 1, icon: 'home', color: 'zest', label: 'Add your listings', body: 'Drop in a few places you’re considering.' },
  { n: 2, icon: 'match', color: 'iris', label: 'Tell us what matters', body: 'Rae’ll only ask what could actually change the decision.' },
  { n: 3, icon: 'wallet', color: 'coral', label: 'Check what we found', body: 'Fix anything that looks off.' },
  { n: 4, icon: 'transit', color: 'signal', label: 'See how they compare', body: 'Cost, commute, tradeoffs, and overall fit.' },
];

const sampleInsights = buildResultsInsights({
  properties: sampleComparison.properties,
  profile: sampleComparison.profile,
  scoresByPropertyId: sampleComparison.scoresByPropertyId,
  costLineItemsByPropertyId: sampleComparison.costLineItemsByPropertyId,
  costSummaryByPropertyId: sampleComparison.costSummaryByPropertyId,
  commuteByPropertyId: sampleComparison.commuteByPropertyId,
});
const rankByPropertyId = Object.fromEntries(sampleInsights.ranking.map((item) => [item.propertyId, item.rank]));
const winner = sampleComparison.properties.find((property) => property.id === sampleInsights.ranking[0]?.propertyId) ?? null;

export default function Home() {
  return (
    <main className="flex flex-col">
      {/* Hero */}
      <section className="relative overflow-hidden px-6 pt-14 pb-20 md:pt-20 md:pb-28">
        <Blob top="6%" left="88%" color="coral" size={380} opacity={0.9} />
        <Blob top="92%" left="8%" color="signal" size={340} shape={1} opacity={0.85} />

        <div className="relative max-w-6xl mx-auto">
          <RaeSays className="mb-10 md:mb-14">I&rsquo;ll help you spot the trade-offs.</RaeSays>

          <div className="grid md:grid-cols-2 gap-14 md:gap-16 items-center">
            <div>
              <h1 className="font-display font-extrabold text-4xl md:text-5xl text-ink max-w-xl mb-6 leading-[1.15]">
                Found a few listings?<br />
                <HandDrawnUnderline>Let&rsquo;s narrow it down.</HandDrawnUnderline>
              </h1>
              <p className="text-ink/75 max-w-md mb-10 text-lg leading-relaxed">
                Compare the real cost, commute, and vibe before you decide.
              </p>

              <div className="flex flex-col sm:flex-row gap-3">
                <RLButton href="/compare/new" size="lg">Get started</RLButton>
                <RLButton href="/compare/sample" variant="secondary" size="lg">See a sample</RLButton>
              </div>
            </div>

            <ChatDemo winner={winner} />
          </div>
        </div>
      </section>

      {/* Problem framing */}
      <section className="px-6 py-14 border-y-2 border-ink bg-cream-raised">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="font-display font-extrabold text-2xl md:text-3xl text-ink mb-3">
            Finding apartments wasn&rsquo;t the problem. Choosing one is.
          </h2>
          <p className="text-base md:text-lg text-ink/70 leading-relaxed">
            Apato helps you compare the things that are hard to keep straight yourself,
            so you can make the call with more than a spreadsheet and a gut feeling.
          </p>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="relative scroll-mt-24 px-6 py-20 overflow-hidden">
        <Blob top="12%" left="10%" color="zest" size={300} opacity={0.55} />
        <Blob top="85%" left="92%" color="coral" size={180} shape={1} opacity={0.28} />
        <h2 className="relative font-display font-extrabold text-2xl md:text-3xl text-center mb-12">
          How it works
        </h2>
        <div className="relative max-w-5xl mx-auto grid sm:grid-cols-2 md:grid-cols-4 gap-5">
          {HOW_IT_WORKS.map((step) => (
            <div key={step.n} className="bg-cream-raised border-2 border-ink rounded-2xl p-5">
              <IconBadge icon={step.icon} color={step.color} size={38} />
              <p className="font-display font-bold text-base mt-3 mb-1">{step.label}</p>
              <p className="text-sm text-ink/70">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Trust strip */}
      <section className="px-6 py-8 border-y-2 border-ink bg-cream-raised">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row flex-wrap items-center justify-center gap-4 sm:gap-10 text-sm font-semibold">
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-signal" aria-hidden="true" />
            No sponsored listings
          </span>
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-signal" aria-hidden="true" />
            Free to use
          </span>
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-signal" aria-hidden="true" />
            We don&rsquo;t sell your data
          </span>
        </div>
      </section>

      {/* Sample teaser */}
      {winner && (
        <section className="relative px-6 py-20 overflow-hidden">
          <Blob top="90%" left="85%" color="iris" size={360} opacity={0.65} />
          <Blob top="8%" left="6%" color="zest" size={190} shape={1} opacity={0.3} />
          <div className="relative max-w-5xl mx-auto">
            <p className="text-sm text-ink/60 text-center mb-2 font-semibold">Sample comparison &middot; Boston</p>
            <h2 className="font-display font-extrabold text-2xl md:text-3xl text-center mb-8">
              See how they compare
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
              {sampleComparison.properties.map((property, index) => {
                const rank = rankByPropertyId[property.id];
                const summary = resultCardSummary(
                  sampleInsights,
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
                    isBestFit={!sampleInsights.isTopTie && rank === 1}
                    isTopTie={Boolean(sampleInsights.isTopTie && sampleInsights.tieGroup.includes(property.id))}
                    rank={rank}
                    summaryStrength={summary.strength}
                    summaryTradeoff={summary.tradeoff}
                    summaryUnknown={summary.unknown}
                    readOnly
                  />
                );
              })}
            </div>

            <div className="text-center mt-6">
              <p className="text-sm text-ink/60 mb-3">Costs, priorities, commute, and the questions still worth asking.</p>
              <Link href="/compare/sample" className="inline-block py-1 text-signal font-bold hover:underline text-sm">
                Explore the full comparison &rarr;
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Closing CTA */}
      <section className="relative px-6 py-20 border-t-2 border-ink bg-cream-raised overflow-hidden">
        <Blob top="10%" left="85%" color="coral" size={320} opacity={0.55} />
        <Blob top="88%" left="12%" color="iris" size={200} shape={1} opacity={0.28} />
        <div className="relative max-w-xl mx-auto text-center">
          <h2 className="font-display font-extrabold text-2xl md:text-3xl mb-2">See which one fits</h2>
          <p className="text-ink/70 mb-8">Add a few listings and start comparing.</p>
          <RLButton href="/compare/new" size="lg">Compare my listings</RLButton>
        </div>
      </section>

      {/* Newsletter signup */}
      <section id="newsletter" className="scroll-mt-24 px-6 py-16 border-t-2 border-ink">
        <div className="max-w-xl mx-auto text-center flex flex-col items-center">
         <h2 className="font-display font-extrabold text-xl md:text-2xl mb-2">Help shape Apato</h2>
          <p className="text-ink/70 mb-1 text-sm md:text-base">
            We&rsquo;re building Apato with young renters. </p>
          <p className="text-ink/70 mb-6 text-sm md:text-base">
          Follow along, try new features, and help shape what we build.
          </p>
          <NewsletterSignup />
        </div>
      </section>
    </main>
  );
}

function ChatDemo({ winner }) {
  return (
    <div className="relative bg-cream-raised border-2 border-ink rounded-2xl p-5 shadow-[var(--shadow-sticker)]">
      <p className="text-xs uppercase tracking-wide text-ink/50 font-bold mb-4">Example conversation</p>

      <div className="flex flex-col gap-3 mb-4">
        <div className="self-start max-w-[85%] bg-cream text-ink text-sm rounded-2xl rounded-bl-sm border-2 border-ink px-4 py-2.5 opacity-0 animate-[fade-in_0.5s_ease-out_0.1s_forwards]">
          What matters most to you in a home?
        </div>
        <div className="self-end max-w-[85%] bg-iris text-white text-sm rounded-2xl rounded-br-sm border-2 border-ink px-4 py-2.5 opacity-0 animate-[fade-in_0.5s_ease-out_0.5s_forwards]">
          Short commute, and honestly I don&rsquo;t want a walk-up.
        </div>
      </div>

      {winner && (
        <div className="border-t-2 border-ink/15 pt-4 opacity-0 animate-[fade-in_0.5s_ease-out_1s_forwards]">
          <p className="font-display font-bold text-ink">{winner.label}</p>
          <p className="text-2xl font-display font-extrabold text-ink mt-0.5">
            {winner.priorityFit}
            <span className="text-sm font-sans font-normal text-ink/60">/100 fit</span>
          </p>
          <p className="text-sm text-ink/70 mt-0.5">{winner.shortAdvantage}</p>
        </div>
      )}
    </div>
  );
}
