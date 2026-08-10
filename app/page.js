import Link from 'next/link';
import Rae from '@/components/Rae';
import RaeSays from '@/components/RaeSays';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import IconBadge from '@/components/IconBadge';
import { sampleComparison } from '@/lib/sampleComparison';

const HOW_IT_WORKS = [
  { n: 1, icon: 'home', color: 'zest', label: 'Add your properties', body: "Paste in the two or three you've already found." },
  { n: 2, icon: 'match', color: 'iris', label: 'Answer a few quick questions', body: 'One page per question, with a skip if you’d rather not.' },
  { n: 3, icon: 'wallet', color: 'coral', label: 'Confirm what we understood', body: "Fix anything we got wrong before we run the numbers." },
  { n: 4, icon: 'transit', color: 'signal', label: 'See your comparison', body: 'Cost, commute, lifestyle, and a fit score for each one.' },
];

const winner = sampleComparison.properties.reduce(
  (best, p) => (!best || p.priorityFit > best.priorityFit ? p : best),
  null,
);

export default function Home() {
  return (
    <main className="flex flex-col">
      {/* Hero */}
      <section className="relative overflow-hidden px-6 pt-14 pb-20 md:pt-20 md:pb-28">
        <Blob top="6%" left="88%" color="coral" size={380} opacity={0.9} />
        <Blob top="92%" left="8%" color="signal" size={340} shape={1} opacity={0.85} />
        <Blob top="20%" left="4%" color="zest" size={200} shape={1} opacity={0.3} />
        <Blob top="78%" left="70%" color="iris" size={220} opacity={0.28} />

        <div className="relative max-w-6xl mx-auto">
          <RaeSays className="mb-10 md:mb-14">I&rsquo;ll help you spot the trade-offs.</RaeSays>

          <div className="grid md:grid-cols-2 gap-14 md:gap-16 items-center">
            <div>
              <h1 className="font-display font-extrabold text-4xl md:text-5xl text-ink max-w-xl mb-6 leading-[1.15]">
                Already found a few properties?<br />
                <span className="rl-underline">Let&rsquo;s see which one fits.</span>
              </h1>
              <p className="text-ink/75 max-w-md mb-10 text-lg leading-relaxed">
                Import what you&rsquo;ve already found from Zillow, StreetEasy, a broker,
                or anywhere else &mdash; we&rsquo;ll handle the real costs, commute, and
                fit from there.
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
          <p className="text-lg md:text-xl text-ink leading-relaxed">
            You didn&rsquo;t need another app to <em className="not-italic font-bold">find</em> an
            apartment &mdash; you already did that part. You needed something to tell you
            which one to actually sign for, instead of a spreadsheet of guesses and a
            gut feeling at 1am.
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="relative px-6 py-20 overflow-hidden">
        <Blob top="12%" left="10%" color="zest" size={300} opacity={0.55} />
        <Blob top="85%" left="92%" color="coral" size={180} shape={1} opacity={0.28} />
        <Blob top="50%" left="60%" color="signal" size={150} opacity={0.2} />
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
            No listings to push &mdash; only the ones you already found
          </span>
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-signal" aria-hidden="true" />
            Free to use
          </span>
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-signal" aria-hidden="true" />
            Your data isn&rsquo;t sold or shared
          </span>
        </div>
      </section>

      {/* Sample teaser */}
      {winner && (
        <section className="relative px-6 py-20 overflow-hidden">
          <Blob top="90%" left="85%" color="iris" size={360} opacity={0.65} />
          <Blob top="8%" left="6%" color="zest" size={190} shape={1} opacity={0.3} />
          <Blob top="45%" left="18%" color="coral" size={140} opacity={0.18} />
          <Blob top="20%" left="80%" color="signal" size={160} shape={1} opacity={0.22} />
          <div className="relative max-w-3xl mx-auto">
            <p className="text-sm text-ink/60 text-center mb-2 font-semibold">
              Static example, not your data &mdash; illustrative only
            </p>
            <h2 className="font-display font-extrabold text-2xl md:text-3xl text-center mb-8">
              Here&rsquo;s what an answer looks like
            </h2>

            <div className="bg-cream-raised border-2 border-ink rounded-2xl p-6 shadow-[var(--shadow-sticker)]">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-sm text-ink/60">{winner.label}</p>
                  <p className="font-display font-bold text-lg">{winner.address}</p>
                </div>
                <div className="text-right">
                  <p className="text-3xl font-display font-extrabold">
                    {winner.priorityFit}
                    <span className="text-base font-normal text-ink/50">/100</span>
                  </p>
                  <p className="text-xs text-ink/60">fit score</p>
                </div>
              </div>
              <p className="text-sm text-ink">
                <span className="font-bold">Strongest advantage:</span> {winner.strongestAdvantage}
              </p>
              <p className="text-sm text-ink mt-1">
                <span className="font-bold">Worth asking about:</span> {winner.topQuestion}
              </p>
            </div>

            <div className="text-center mt-6">
              <Link href="/compare/sample" className="text-signal font-bold hover:underline text-sm">
                See the full sample comparison &rarr;
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Closing CTA */}
      <section className="relative px-6 py-20 border-t-2 border-ink bg-cream-raised overflow-hidden">
        <Blob top="10%" left="85%" color="coral" size={320} opacity={0.55} />
        <Blob top="88%" left="12%" color="iris" size={200} shape={1} opacity={0.28} />
        <Blob top="55%" left="35%" color="zest" size={150} opacity={0.18} />
        <div className="relative max-w-xl mx-auto text-center">
          <h2 className="font-display font-extrabold text-2xl md:text-3xl mb-2">Ready to see which one fits?</h2>
          <p className="text-ink/70 mb-8">It takes a few minutes, and you can stop anytime.</p>
          <RLButton href="/compare/new" size="lg">Get started</RLButton>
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
          Short commute, and honestly I don&rsquo;t want a walk-up this time.
        </div>
      </div>

      {winner && (
        <div className="border-t-2 border-ink/15 pt-4 flex items-center justify-between opacity-0 animate-[fade-in_0.5s_ease-out_1s_forwards]">
          <div>
            <p className="text-xs text-ink/60">Fit for {winner.label}</p>
            <p className="text-sm text-ink font-bold">{winner.strongestAdvantage}</p>
          </div>
          <p className="text-2xl font-display font-extrabold text-ink">
            {winner.priorityFit}
            <span className="text-sm font-normal text-ink/50">/100</span>
          </p>
        </div>
      )}
      <Rae size={40} className="absolute -top-4 -right-4" />
    </div>
  );
}
