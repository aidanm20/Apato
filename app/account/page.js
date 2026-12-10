'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { safeHttpUrl } from '@/lib/safeUrl';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import { CrownBadge } from '@/components/results/PropertyCard';
import { propertyLabel } from '@/lib/propertyLabel';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';

const COMPARISON_STATUS_LABEL = {
  draft: 'Adding listings',
  conversation: 'Setting priorities',
  profile_confirmed: 'Ready to compare',
  generated: 'Results ready',
};

function ListingName({ property }) {
  const name = propertyLabel(property, 'Listing details pending');
  const content = <span className="font-display font-bold leading-tight">{name}</span>;
  const href = property.source === 'link' ? safeHttpUrl(property.source_url) : null;
  if (!href) return content;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="hover:text-signal hover:underline" title="Open original listing">
      {content} <span aria-hidden="true">↗</span>
    </a>
  );
}

function ShareButton({ comparisonId }) {
  const [state, setState] = useState('idle');

  async function share() {
    setState('working');
    try {
      const response = await fetch(`/api/comparisons/${comparisonId}/share`, { method: 'POST' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not create a share link.');
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(result.shareUrl);
      else window.prompt('Copy this share link:', result.shareUrl);
      setState('copied');
      window.setTimeout(() => setState('idle'), 2500);
    } catch {
      setState('error');
    }
  }

  return (
    <button type="button" onClick={share} disabled={state === 'working'} className="text-sm font-bold text-ink underline decoration-2 underline-offset-4 disabled:opacity-50">
      {state === 'working' ? 'Creating link…' : state === 'copied' ? 'Link copied!' : state === 'error' ? 'Try sharing again' : 'Share'}
    </button>
  );
}

function ComparisonCard({ comparison, isMostRecent, onDelete, deleting }) {
  const resultsHref = comparison.status === 'generated' ? `/compare/${comparison.id}/results` : `/compare/${comparison.id}`;
  const crownByPropertyId = comparison.crownByPropertyId ?? {};

  return (
    <article className={`rounded-2xl border-2 border-ink bg-cream-raised p-4 ${isMostRecent ? 'shadow-[var(--shadow-sticker)]' : ''}`}>
      <header className="mb-4">
        {isMostRecent && <p className="mb-0.5 text-xs font-bold uppercase tracking-wide text-ink/50">Current Comparison</p>}
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 font-display font-bold">{comparison.name ?? `Comparison started ${new Date(comparison.created_at).toLocaleDateString()}`}</h2>
          <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold">
            {COMPARISON_STATUS_LABEL[comparison.status] ?? comparison.status}
          </span>
        </div>
      </header>

      <div className="space-y-2">
        {comparison.comparison_properties.map((property) => {
          const nickname = String(property.nickname ?? '').trim();
          const image = property.image_urls?.find(Boolean);
          return (
            <div key={property.id} className="flex items-center gap-3 rounded-xl border-2 border-ink/10 bg-white p-2.5">
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element -- arbitrary external listing photos cannot be allowlisted
                <img src={image} alt="" className="h-14 w-20 shrink-0 rounded-lg border border-ink/15 object-cover" />
              ) : (
                <div className="grid h-14 w-20 shrink-0 place-items-center rounded-lg border border-dashed border-ink/25 bg-cream text-[10px] font-semibold text-ink/40">No photo</div>
              )}
              <div className="min-w-0 flex-1 text-sm">
                <ListingName property={property} />
                {nickname && property.address && <p className="mt-0.5 truncate text-xs font-semibold text-ink/45">{property.address}</p>}
              </div>
              <CrownBadge
                rank={crownByPropertyId[property.id] === 'gold' ? 1 : crownByPropertyId[property.id] === 'silver' ? 2 : null}
                tied={crownByPropertyId[property.id] === 'tie'}
                compact
              />
            </div>
          );
        })}
      </div>

      {comparison.resultOutcome === 'tie' && <p className="mt-3 text-xs font-bold text-ink/55">Result: too close to call</p>}

      <footer className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Link href={resultsHref} className="inline-block py-1 text-sm font-bold text-signal underline decoration-2 underline-offset-4">
          {comparison.status === 'generated' ? 'View results' : 'Continue'}
        </Link>
        {comparison.status === 'generated' && <ShareButton comparisonId={comparison.id} />}
        <button type="button" disabled={deleting} onClick={() => onDelete(comparison)} className="text-sm font-bold text-coral underline decoration-2 underline-offset-4 disabled:opacity-50">
          {deleting ? 'Deleting…' : 'Delete'}
        </button>
      </footer>
    </article>
  );
}

export default function AccountPage() {
  const [comparisons, setComparisons] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/comparisons')
      .then((response) => response.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setComparisons(data.comparisons);
      })
      .catch((requestError) => setError(requestError.message));
  }, []);

  async function deleteComparison(comparison) {
    const label = comparison.name ?? `the comparison from ${new Date(comparison.created_at).toLocaleDateString()}`;
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
    setDeletingId(comparison.id);
    setError('');
    try {
      const response = await fetch(`/api/comparisons/${comparison.id}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not delete this comparison.');
      setComparisons((current) => current.filter((item) => item.id !== comparison.id));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="8%" left="85%" color="iris" size={300} opacity={0.5} />
      <Blob top="90%" left="10%" color="zest" size={260} shape={1} opacity={0.38} />
      <Blob top="15%" left="6%" color="coral" size={190} shape={2} opacity={0.28} />
      <Blob top="65%" left="80%" color="signal" size={210} shape={3} opacity={0.25} />

      <div className="relative mx-auto max-w-3xl px-6 py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-extrabold">My <HandDrawnUnderline variant={2}>Comparisons</HandDrawnUnderline></h1>
          <RLButton href="/compare/new">Start a New Comparison</RLButton>
        </div>

        {error && <p role="alert" className="mb-4 text-sm font-semibold text-coral">{error}</p>}
        {comparisons === null && !error && <p className="text-ink/60">Loading...</p>}
        {comparisons?.length === 0 && <p className="text-ink/60">You haven&rsquo;t started a Comparison yet. <Link href="/compare/new" className="font-semibold text-signal underline">Start one now</Link>.</p>}

        <div className="space-y-4">
          {comparisons?.map((comparison, index) => (
            <ComparisonCard key={comparison.id} comparison={comparison} isMostRecent={index === 0} onDelete={deleteComparison} deleting={deletingId === comparison.id} />
          ))}
        </div>
      </div>
    </main>
  );
}
