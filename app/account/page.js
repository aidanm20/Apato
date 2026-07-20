'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const STATUS_LABEL = {
  contact_first: 'Contact First',
  apply: 'Apply',
  schedule_visit: 'Schedule a Visit',
  save: 'Save',
  reject: 'Reject',
  not_sure: 'Not Sure',
};

const COMPARISON_STATUS_LABEL = {
  draft: 'Importing properties',
  conversation: 'Answering questions',
  profile_confirmed: 'Ready to generate',
  generated: 'Comparison ready',
};

function ComparisonCard({ comparison, isMostRecent }) {
  const totalOpenQuestions = comparison.comparison_properties.reduce((s, p) => s + p.openQuestionCount, 0);
  const resultsHref = comparison.status === 'generated'
    ? `/compare/${comparison.id}/results`
    : `/compare/${comparison.id}`;

  return (
    <div className={`border rounded-xl p-4 ${isMostRecent ? 'border-black' : ''}`}>
      <div className="flex items-center justify-between mb-2">
        <div>
          {isMostRecent && <p className="text-xs uppercase tracking-wide text-gray-500 mb-0.5">Current comparison</p>}
          <p className="font-semibold">{comparison.name ?? `Comparison started ${new Date(comparison.created_at).toLocaleDateString()}`}</p>
        </div>
        <span className="text-xs text-gray-500">{COMPARISON_STATUS_LABEL[comparison.status] ?? comparison.status}</span>
      </div>

      <div className="space-y-1 mb-3">
        {comparison.comparison_properties.map((p) => (
          <div key={p.id} className="flex items-center justify-between text-sm">
            <span className="truncate">{p.address ?? 'Property (address pending)'}</span>
            <span className="flex items-center gap-2 flex-shrink-0">
              {p.openQuestionCount > 0 && (
                <span className="text-amber-600 text-xs">{p.openQuestionCount} open question{p.openQuestionCount === 1 ? '' : 's'}</span>
              )}
              {p.decisionStatus && (
                <span className="text-xs bg-gray-100 text-gray-800 rounded-full px-2 py-0.5">{STATUS_LABEL[p.decisionStatus]}</span>
              )}
            </span>
          </div>
        ))}
      </div>

      {totalOpenQuestions > 0 && (
        <p className="text-xs text-amber-600 mb-3">
          {totalOpenQuestions} question{totalOpenQuestions === 1 ? '' : 's'} still worth confirming before you decide.
        </p>
      )}

      <Link href={resultsHref} className="text-sm font-medium underline">
        {comparison.status === 'generated' ? 'View comparison' : 'Continue'}
      </Link>
    </div>
  );
}

export default function AccountPage() {
  const [comparisons, setComparisons] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/comparisons')
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setComparisons(data.comparisons);
      })
      .catch((err) => setError(err.message));
  }, []);

  return (
    <main className="min-h-screen px-6 py-10 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Your Comparisons</h1>
        <Link
          href="/compare/new"
          className="bg-black text-white text-sm px-4 py-2 rounded-lg hover:bg-gray-800"
        >
          Start a New Comparison
        </Link>
      </div>

      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

      {comparisons === null && !error && <p className="text-gray-500">Loading...</p>}

      {comparisons?.length === 0 && (
        <p className="text-gray-500">
          You haven&rsquo;t started a comparison yet. <Link href="/compare/new" className="underline">Start one now</Link>.
        </p>
      )}

      <div className="space-y-4">
        {comparisons?.map((c, i) => (
          <ComparisonCard key={c.id} comparison={c} isMostRecent={i === 0} />
        ))}
      </div>
    </main>
  );
}
