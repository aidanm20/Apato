import { supabase } from '@/lib/supabase';
import { notFound } from 'next/navigation';
import { authorizeComparison } from '@/lib/authorizeComparison';
import StepNav from '@/components/StepNav';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import { furthestStepIndex } from '@/lib/steps';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import { propertyLabel } from '@/lib/propertyLabel';
import ListingTitleLink from '@/components/ListingTitleLink';

const STATUS_CTA = {
  draft: { href: (id) => `/compare/${id}/priorities`, label: 'Set priorities' },
  conversation: { href: (id) => `/compare/${id}/priorities`, label: 'Keep setting priorities' },
  profile_confirmed: { href: (id) => `/compare/${id}/results`, label: 'View Results' },
  generated: { href: (id) => `/compare/${id}/results`, label: 'View Results' },
};

const SOURCE_LABEL = {
  link: 'Listing link',
  photo: 'From photo',
  tracked_listing: 'Tracked listing',
  manual: 'Manual entry',
};

export default async function ComparisonOverviewPage({ params }) {
  const { id } = await params;
  const comparison = await authorizeComparison(id);

  if (!comparison) notFound();

  const { data: properties } = await supabase
    .from('comparison_properties')
    .select('*')
    .eq('comparison_id', id)
    .order('position');

  const cta = STATUS_CTA[comparison.status] ?? STATUS_CTA.draft;
  const propertyCount = (properties ?? []).length;
  const isSingle = propertyCount === 1;

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="7%" left="87%" color="signal" size={300} opacity={0.45} />
      <Blob top="90%" left="9%" color="zest" size={260} shape={1} opacity={0.4} />
      <Blob top="20%" left="6%" color="coral" size={190} shape={2} opacity={0.28} />
      <Blob top="65%" left="80%" color="iris" size={210} shape={3} opacity={0.25} />
      <div className="relative px-6 py-10 max-w-3xl mx-auto">
      <StepNav comparisonId={id} currentIndex={0} furthestIndex={furthestStepIndex(comparison.status)} prioritiesComplete={['profile_confirmed', 'generated'].includes(comparison.status)} />
      <div className="flex items-start justify-between gap-4 flex-wrap mb-1">
        <h1 className="font-display font-extrabold text-2xl">{isSingle ? 'Listing added' : 'Listings added'}</h1>
      </div>
      <p className="text-ink/70 mb-8">
        {isSingle
          ? 'Next, a few quick questions build your priorities, then we evaluate this listing against them.'
          : 'Next, a few quick questions build your priorities, then we compare these listings against them.'}
      </p>

      {(properties ?? []).length === 0 ? (
        <div className="border-2 border-dashed border-ink/40 rounded-2xl p-6 mb-8 text-center">
          <p className="text-sm text-ink/70">No listings have been added to this Comparison yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          {(properties ?? []).map((p, i) => (
            <div key={p.id} className="border-2 border-ink rounded-2xl bg-cream-raised overflow-hidden">
              {p.image_urls?.length > 0 ? (
                // eslint-disable-next-line @next/next/no-img-element -- arbitrary external listing photos, no fixed domain to allowlist
                <img
                  src={p.image_urls[0]}
                  alt={p.address ? `Photo of ${p.address}` : 'Listing photo'}
                  className="h-36 w-full object-cover border-b-2 border-ink bg-cream"
                />
              ) : (
                <div className="h-24 w-full border-b-2 border-dashed border-ink/40 flex items-center justify-center text-xs text-ink/50">
                  No photos yet
                </div>
              )}
              <div className="p-4">
              <div className="flex items-center gap-2 mb-1.5">
                <span
                  className="shrink-0 w-5 h-5 rounded-full text-white text-xs font-bold flex items-center justify-center border-2 border-ink"
                  style={{ backgroundColor: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }}
                  aria-hidden="true"
                >
                  {String.fromCharCode(65 + i)}
                </span>
                <ListingTitleLink property={p} className="min-w-0 truncate font-bold">
                  <span>{propertyLabel(p, 'No address yet')}</span>
                </ListingTitleLink>
              </div>
              <p className="text-sm text-ink/70">
                {p.rent ? `$${p.rent.toLocaleString()}/mo` : 'Rent unknown'}
                {p.sqft ? ` · ${p.sqft} sqft` : ''}
              </p>
              <p className="text-xs text-ink/50 mt-1">{SOURCE_LABEL[p.source] ?? p.source}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <RLButton href={cta.href(id)} size="lg">{cta.label}</RLButton>
      </div>
    </main>
  );
}
