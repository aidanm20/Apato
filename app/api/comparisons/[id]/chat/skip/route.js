import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { getProperties, getOrCreateProfile } from '@/lib/profile';

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const properties = await getProperties(comparisonId);
  if (properties.length < 2) {
    return Response.json({ error: 'Need at least 2 confirmed properties before starting the conversation.' }, { status: 400 });
  }

  await getOrCreateProfile(comparisonId);

  if (comparison.status === 'draft') {
    await supabase.from('comparisons').update({ status: 'conversation' }).eq('id', comparisonId);
  }

  return Response.json({ ok: true });
}
