import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { notFound } from 'next/navigation';
import { getSessionToken } from '@/lib/session';

const STATUS_CTA = {
  draft: { href: (id) => `/compare/${id}/chat`, label: 'Start the Conversation' },
  conversation: { href: (id) => `/compare/${id}/chat`, label: 'Continue the Conversation' },
  profile_confirmed: { href: (id) => `/compare/${id}/profile`, label: 'Review Your Profile' },
  generated: { href: (id) => `/compare/${id}/results`, label: 'View Results' },
};

export default async function ComparisonOverviewPage({ params }) {
  const { id } = await params;
  const sessionToken = await getSessionToken();

  const { data: comparison } = await supabase
    .from('comparisons')
    .select('*')
    .eq('id', id)
    .eq('session_token', sessionToken ?? '')
    .maybeSingle();

  if (!comparison) notFound();

  const { data: properties } = await supabase
    .from('comparison_properties')
    .select('*')
    .eq('comparison_id', id)
    .order('position');

  const cta = STATUS_CTA[comparison.status] ?? STATUS_CTA.draft;

  return (
    <main className="min-h-screen px-6 py-10 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-1">Properties Imported</h1>
      <p className="text-gray-600 mb-8">
        Next, the AI compares these properties and asks only the questions that could
        change your decision.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        {(properties ?? []).map((p) => (
          <div key={p.id} className="border rounded-xl p-4">
            <p className="font-semibold">{p.address ?? 'No address yet'}</p>
            <p className="text-sm text-gray-500">
              {p.rent ? `$${p.rent}/mo` : 'Rent unknown'}
              {p.sqft ? ` · ${p.sqft} sqft` : ''}
            </p>
            <p className="text-xs text-gray-400 mt-1">Source: {p.source}</p>
          </div>
        ))}
      </div>

      <Link
        href={cta.href(id)}
        className="inline-block bg-black text-white px-6 py-3 rounded-lg font-medium hover:bg-gray-800"
      >
        {cta.label}
      </Link>
    </main>
  );
}
