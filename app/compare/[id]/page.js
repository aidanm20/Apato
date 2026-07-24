import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { notFound } from 'next/navigation';
import { authorizeComparison } from '@/lib/authorizeComparison';
import StepNav from '@/components/StepNav';
import { furthestStepIndex } from '@/lib/steps';
import { PROPERTY_COLOR } from '@/lib/chartColors';

const STATUS_CTA = {
  draft: { href: (id) => `/compare/${id}/chat`, label: 'Start the Conversation' },
  conversation: { href: (id) => `/compare/${id}/chat`, label: 'Continue the Conversation' },
  profile_confirmed: { href: (id) => `/compare/${id}/profile`, label: 'Review Your Profile' },
  generated: { href: (id) => `/compare/${id}/results`, label: 'View Results' },
};

const SOURCE_LABEL = {
  link: 'Listing link',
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

  return (
    <main className="min-h-screen px-6 py-10 max-w-3xl mx-auto">
      <StepNav comparisonId={id} currentIndex={0} furthestIndex={furthestStepIndex(comparison.status)} />
      <h1 className="text-2xl font-bold mb-1">Properties Imported</h1>
      <p className="text-gray-600 mb-8">
        Next, the AI compares these properties and asks only the questions that could
        change your decision.
      </p>

      {(properties ?? []).length === 0 ? (
        <div className="border border-dashed border-gray-300 rounded-xl p-6 mb-8 text-center">
          <p className="text-sm text-gray-600">No properties were imported for this comparison.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          {(properties ?? []).map((p, i) => (
            <div key={p.id} className="border border-gray-300 rounded-xl p-4 bg-white">
              <div className="flex items-center gap-2 mb-1.5">
                <span
                  className="shrink-0 w-5 h-5 rounded-full text-white text-xs font-semibold flex items-center justify-center"
                  style={{ backgroundColor: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }}
                  aria-hidden="true"
                >
                  {String.fromCharCode(65 + i)}
                </span>
                <p className="font-semibold truncate">{p.address ?? 'No address yet'}</p>
              </div>
              <p className="text-sm text-gray-500">
                {p.rent ? `$${p.rent.toLocaleString()}/mo` : 'Rent unknown'}
                {p.sqft ? ` · ${p.sqft} sqft` : ''}
              </p>
              <p className="text-xs text-gray-400 mt-1">{SOURCE_LABEL[p.source] ?? p.source}</p>
            </div>
          ))}
        </div>
      )}

      <Link
        href={cta.href(id)}
        className="inline-block bg-green-700 text-white px-6 py-3 rounded-lg font-medium hover:bg-green-800"
      >
        {cta.label}
      </Link>
    </main>
  );
}
