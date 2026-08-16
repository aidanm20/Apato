'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import { propertyLabel } from '@/lib/propertyLabel';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';

const STATUS_LABEL = {
  contact_first: 'Contact First',
  apply: 'Apply',
  schedule_visit: 'Schedule a Visit',
  save: 'Save',
  reject: 'Reject',
  not_sure: 'Not Sure',
};

const COMPARISON_STATUS_LABEL = {
  draft: 'Adding listings',
  conversation: 'Setting priorities',
  profile_confirmed: 'Ready to generate',
  generated: 'Results ready',
};

function ComparisonCard({ comparison, isMostRecent }) {
  const totalOpenQuestions = comparison.comparison_properties.reduce((s, p) => s + p.openQuestionCount, 0);
  const resultsHref = comparison.status === 'generated'
    ? `/compare/${comparison.id}/results`
    : `/compare/${comparison.id}`;

  return (
    <div className={`border-2 border-ink rounded-2xl bg-cream-raised p-4 ${isMostRecent ? 'shadow-[var(--shadow-sticker)]' : ''}`}>
      <div className="flex items-center justify-between mb-2 gap-2">
        <div>
          {isMostRecent && <p className="text-xs font-bold uppercase tracking-wide text-ink/50 mb-0.5">Current Rental Case</p>}
          <p className="font-display font-bold">{comparison.name ?? `Rental Case started ${new Date(comparison.created_at).toLocaleDateString()}`}</p>
        </div>
        <span className="text-xs font-semibold text-ink/60 shrink-0">{COMPARISON_STATUS_LABEL[comparison.status] ?? comparison.status}</span>
      </div>

      <div className="space-y-1 mb-3">
        {comparison.comparison_properties.map((p) => (
          <div key={p.id} className="flex items-center justify-between text-sm">
            <span className="truncate">{propertyLabel(p, 'Property (address pending)')}</span>
            <span className="flex items-center gap-2 flex-shrink-0">
              {p.openQuestionCount > 0 && (
                <span className="text-ink text-xs font-semibold">{p.openQuestionCount} open question{p.openQuestionCount === 1 ? '' : 's'}</span>
              )}
              {p.decisionStatus && (
                <span className="text-xs font-semibold bg-cream border-2 border-ink text-ink rounded-full px-2 py-0.5">{STATUS_LABEL[p.decisionStatus]}</span>
              )}
            </span>
          </div>
        ))}
      </div>

      {totalOpenQuestions > 0 && (
        <p className="text-xs text-ink mb-3">
          {totalOpenQuestions} question{totalOpenQuestions === 1 ? '' : 's'} still worth confirming before you decide.
        </p>
      )}

      <Link href={resultsHref} className="text-sm font-bold text-signal hover:underline">
        {comparison.status === 'generated' ? 'View results' : 'Continue'}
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
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="8%" left="85%" color="iris" size={300} opacity={0.5} />
      <Blob top="90%" left="10%" color="zest" size={260} shape={1} opacity={0.38} />
      <Blob top="15%" left="6%" color="coral" size={190} shape={2} opacity={0.28} />
      <Blob top="65%" left="80%" color="signal" size={210} shape={3} opacity={0.25} />

      <div className="relative px-6 py-10 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
        <h1 className="font-display font-extrabold text-2xl">
          My <HandDrawnUnderline variant={2}>Rental Cases</HandDrawnUnderline>
        </h1>
        <RLButton href="/compare/new">Start a New Rental Case</RLButton>
      </div>

      {error && <p className="text-coral text-sm mb-4 font-semibold">{error}</p>}

      {comparisons === null && !error && <p className="text-ink/60">Loading...</p>}

      {comparisons?.length === 0 && (
        <p className="text-ink/60">
          You haven&rsquo;t started a Rental Case yet. <Link href="/compare/new" className="text-signal font-semibold underline">Start one now</Link>.
        </p>
      )}

      <div className="space-y-4">
        {comparisons?.map((c, i) => (
          <ComparisonCard key={c.id} comparison={c} isMostRecent={i === 0} />
        ))}
      </div>
      </div>
    </main>
  );
}
