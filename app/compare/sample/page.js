import ComparisonCard from '@/components/ComparisonCard';
import RaeSays from '@/components/RaeSays';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import { sampleComparison } from '@/lib/sampleComparison';

export default function SampleComparisonPage() {
  const winnerId = sampleComparison.properties.reduce(
    (best, p) => (!best || p.priorityFit > best.priorityFit ? p : best),
    null,
  )?.id;

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="6%" left="88%" color="coral" size={360} opacity={0.5} />
      <Blob top="90%" left="8%" color="iris" size={280} shape={1} opacity={0.38} />
      <Blob top="22%" left="5%" color="zest" size={190} shape={2} opacity={0.28} />
      <Blob top="68%" left="80%" color="signal" size={210} shape={3} opacity={0.25} />

      <div className="relative px-6 py-10 max-w-5xl mx-auto">
        <div className="inline-block mb-4 text-left">
          <RaeSays>Here&rsquo;s what actually changes.</RaeSays>
        </div>
        <p className="text-sm font-semibold text-ink/60 mb-1">Sample comparison — static example, not your data</p>
        <h1 className="font-display font-extrabold text-3xl mb-1">{sampleComparison.name}</h1>
        <p className="text-ink/70 mb-8 max-w-2xl">
          This is what a comparison looks like once costs, priorities, and unresolved
          questions are filled in. Scores reflect fit for one hypothetical renter, not
          overall property quality.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-10 items-start">
          {sampleComparison.properties.map((p) => (
            <ComparisonCard key={p.id} property={p} highlight={p.id === winnerId} />
          ))}
        </div>

        <div className="text-center">
          <RLButton href="/compare/new" size="lg">Start Comparing My Own Properties</RLButton>
        </div>
      </div>
    </main>
  );
}
