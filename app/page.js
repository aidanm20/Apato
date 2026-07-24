import Link from 'next/link';
import { sampleComparison } from '@/lib/sampleComparison';

const HOW_IT_WORKS = [
  { n: 1, label: 'Add your properties', body: "Paste in the two or three you've already found." },
  { n: 2, label: 'Have a conversation', body: 'Tell us what matters to you, in your own words.' },
  { n: 3, label: 'Confirm what we understood', body: "Fix anything we got wrong before we run the numbers." },
  { n: 4, label: 'See your comparison', body: 'Cost, commute, lifestyle, and a fit score for each one.' },
];

const winner = sampleComparison.properties.reduce(
  (best, p) => (!best || p.priorityFit > best.priorityFit ? p : best),
  null,
);

export default function Home() {
  return (
    <main className="flex flex-col">
      {/* Hero */}
      <section className="px-6 pt-16 pb-20 md:pt-24 md:pb-28">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-12 md:gap-16 items-center">
          <div>
            <p className="uppercase tracking-wide text-xs font-medium text-green-700 mb-4">
              This is not another apartment-search website
            </p>
            <h1 className="text-4xl md:text-5xl font-bold text-gray-900 max-w-xl mb-4 leading-tight">
              Already found a few properties?
            </h1>
            <p className="text-xl md:text-2xl text-gray-700 max-w-lg mb-6">
              Let&rsquo;s see which one truly fits your life.
            </p>
            <p className="text-gray-600 max-w-md mb-8">
              Import what you&rsquo;ve already found from Zillow, StreetEasy, a broker,
              or anywhere else &mdash; we&rsquo;ll handle the real costs, commute, and
              fit from there.
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                href="/compare/new"
                className="bg-green-700 text-white px-6 py-3 rounded-lg font-medium hover:bg-green-800 text-center"
              >
                Start Comparing My Properties
              </Link>
              <Link
                href="/compare/sample"
                className="border border-gray-300 text-gray-900 px-6 py-3 rounded-lg font-medium hover:bg-gray-50 text-center"
              >
                View a Sample Comparison
              </Link>
            </div>
          </div>

          <ChatDemo winner={winner} />
        </div>
      </section>

      {/* Problem framing */}
      <section className="px-6 py-14 border-t border-gray-100 bg-gray-50">
        <div className="max-w-2xl mx-auto text-center">
          <p className="text-lg md:text-xl text-gray-800 leading-relaxed">
            You didn&rsquo;t need another app to <em className="not-italic font-medium">find</em> an
            apartment &mdash; you already did that part. You needed something to tell you
            which one to actually sign for, instead of a spreadsheet of guesses and a
            gut feeling at 1am.
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="px-6 py-16">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 text-center mb-10">How it works</h2>
          <ol className="flex flex-col md:flex-row md:items-start gap-6 md:gap-4">
            {HOW_IT_WORKS.map((step, i) => (
              <li key={step.n} className="flex md:flex-col gap-4 md:gap-3 flex-1">
                <div className="flex items-center gap-3 md:flex-col md:items-start md:gap-3">
                  <span className="shrink-0 w-8 h-8 rounded-full bg-green-700 text-white text-sm font-semibold flex items-center justify-center">
                    {step.n}
                  </span>
                  {i < HOW_IT_WORKS.length - 1 && (
                    <span className="hidden md:block h-px flex-1 bg-gray-200 self-start mt-4" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <p className="font-semibold text-gray-900 mb-1">{step.label}</p>
                  <p className="text-sm text-gray-600">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Trust strip */}
      <section className="px-6 py-8 border-y border-gray-100">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row flex-wrap items-center justify-center gap-4 sm:gap-8 text-sm text-gray-700">
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-green-700" aria-hidden="true" />
            No listings to push &mdash; only the ones you already found
          </span>
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-green-700" aria-hidden="true" />
            Free to use
          </span>
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-green-700" aria-hidden="true" />
            Your data isn&rsquo;t sold or shared
          </span>
        </div>
      </section>

      {/* Sample teaser */}
      {winner && (
        <section className="px-6 py-16">
          <div className="max-w-3xl mx-auto">
            <p className="text-sm text-gray-500 text-center mb-2">
              Static example, not your data &mdash; illustrative only
            </p>
            <h2 className="text-2xl font-bold text-gray-900 text-center mb-8">
              Here&rsquo;s what an answer looks like
            </h2>

            <div className="border border-gray-300 rounded-xl p-6">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-sm text-gray-500">{winner.label}</p>
                  <p className="font-semibold text-gray-900">{winner.address}</p>
                </div>
                <div className="text-right">
                  <p className="text-3xl font-bold text-gray-900">
                    {winner.priorityFit}
                    <span className="text-base font-normal text-gray-500">/100</span>
                  </p>
                  <p className="text-xs text-gray-500">fit score</p>
                </div>
              </div>
              <p className="text-sm text-gray-700">
                <span className="font-medium">Strongest advantage:</span> {winner.strongestAdvantage}
              </p>
              <p className="text-sm text-gray-700 mt-1">
                <span className="font-medium">Worth asking about:</span> {winner.topQuestion}
              </p>
            </div>

            <div className="text-center mt-6">
              <Link href="/compare/sample" className="text-green-700 font-medium hover:underline text-sm">
                See the full sample comparison &rarr;
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Closing CTA */}
      <section className="px-6 py-16 border-t border-gray-100 bg-gray-50">
        <div className="max-w-xl mx-auto text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Ready to see which one fits?</h2>
          <p className="text-gray-600 mb-8">It takes a few minutes, and you can stop anytime.</p>
          <Link
            href="/compare/new"
            className="inline-block bg-green-700 text-white px-6 py-3 rounded-lg font-medium hover:bg-green-800"
          >
            Start Comparing My Properties
          </Link>
        </div>
      </section>
    </main>
  );
}

function ChatDemo({ winner }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-none">
      <p className="text-xs uppercase tracking-wide text-gray-400 mb-4">Example conversation</p>

      <div className="flex flex-col gap-3 mb-4">
        <div className="self-start max-w-[85%] bg-gray-100 text-gray-900 text-sm rounded-xl rounded-bl-sm px-4 py-2.5 opacity-0 animate-[fade-in_0.5s_ease-out_0.1s_forwards]">
          What matters most to you in a home?
        </div>
        <div className="self-end max-w-[85%] bg-green-700 text-white text-sm rounded-xl rounded-br-sm px-4 py-2.5 opacity-0 animate-[fade-in_0.5s_ease-out_0.5s_forwards]">
          Short commute, and honestly I don&rsquo;t want a walk-up this time.
        </div>
      </div>

      {winner && (
        <div className="border-t border-gray-100 pt-4 flex items-center justify-between opacity-0 animate-[fade-in_0.5s_ease-out_1s_forwards]">
          <div>
            <p className="text-xs text-gray-500">Fit for {winner.label}</p>
            <p className="text-sm text-gray-800 font-medium">{winner.strongestAdvantage}</p>
          </div>
          <p className="text-2xl font-bold text-gray-900">
            {winner.priorityFit}
            <span className="text-sm font-normal text-gray-500">/100</span>
          </p>
        </div>
      )}
    </div>
  );
}
