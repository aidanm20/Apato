import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { computeDiff } from '@/lib/comparisonAI';

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { data: properties, error } = await supabase
    .from('comparison_properties')
    .select('*')
    .eq('comparison_id', comparisonId)
    .order('position');

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  if (!properties || properties.length < 2) {
    return Response.json({ error: 'Need at least 2 properties to compare.' }, { status: 400 });
  }

  try {
    const diff = await computeDiff(properties);
    return Response.json({ diff });
  } catch (err) {
    return Response.json({ error: `Diff analysis failed: ${err.message}` }, { status: 502 });
  }
}
