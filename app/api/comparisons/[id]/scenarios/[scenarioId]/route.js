import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';

export async function DELETE(request, { params }) {
  const { id: comparisonId, scenarioId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { error } = await supabase
    .from('scenarios')
    .delete()
    .eq('id', scenarioId)
    .eq('comparison_id', comparisonId);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  return Response.json({ ok: true });
}
