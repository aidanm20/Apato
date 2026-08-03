import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { getMapRoutes } from '@/lib/mapDestinations';

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { mode, destinationType, maxNearby } = await request.json();

  const { data: properties } = await supabase
    .from('comparison_properties')
    .select('*')
    .eq('comparison_id', comparisonId)
    .order('position');

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('comparison_id', comparisonId)
    .maybeSingle();

  try {
    const result = await getMapRoutes({ properties: properties ?? [], profile, mode, destinationType, maxNearby });
    return Response.json(result);
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
