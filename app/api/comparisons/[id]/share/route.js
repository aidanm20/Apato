import { authorizeComparison } from '@/lib/authorizeComparison';
import { supabase } from '@/lib/supabase';

export async function POST(request, { params }) {
  const { id } = await params;
  const comparison = await authorizeComparison(id);
  if (!comparison) return Response.json({ error: 'Not found' }, { status: 404 });
  if (comparison.status !== 'generated') {
    return Response.json({ error: 'Run the comparison before sharing it.' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('comparison_shares')
    .upsert({ comparison_id: id, enabled: true, updated_at: new Date().toISOString() }, { onConflict: 'comparison_id' })
    .select('token')
    .single();
  if (error) return Response.json({ error: error.message }, { status: 500 });

  return Response.json({ shareUrl: `${request.nextUrl.origin}/share/${data.token}` });
}
