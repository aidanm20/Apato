import Link from 'next/link';
import ComparisonCard from '@/components/ComparisonCard';
import { sampleComparison } from '@/lib/sampleComparison';

export default function SampleComparisonPage() {
  return (
    <main className="min-h-screen px-6 py-10 max-w-5xl mx-auto">
      <p className="text-sm text-gray-500 mb-1">Sample comparison — static example, not your data</p>
      <h1 className="text-2xl font-bold mb-1">{sampleComparison.name}</h1>
      <p className="text-gray-600 mb-8">
        This is what a comparison looks like once costs, priorities, and unresolved
        questions are filled in. Scores reflect fit for one hypothetical renter, not
        overall property quality.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-10">
        {sampleComparison.properties.map((p) => (
          <ComparisonCard key={p.id} property={p} />
        ))}
      </div>

      <div className="text-center">
        <Link
          href="/compare/new"
          className="bg-black text-white px-6 py-3 rounded-lg font-medium hover:bg-gray-800"
        >
          Start Comparing My Own Properties
        </Link>
      </div>
    </main>
  );
}
