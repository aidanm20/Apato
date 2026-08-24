import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';

export async function GET(request, { params }) {
  const { id } = await params;
  const comparison = await authorizeComparison(id);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { data: properties, error } = await supabase
    .from('comparison_properties')
    .select('*')
    .eq('comparison_id', id)
    .order('position');

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ comparison, properties });
}

const CASE_STATUSES = ['comparing_options', 'planning_visit', 'applying', 'completed', 'closed'];

export async function PATCH(request, { params }) {
  const { id } = await params;
  const comparison = await authorizeComparison(id);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const body = await request.json();
  if (!CASE_STATUSES.includes(body.case_status)) {
    return Response.json({ error: 'Invalid case_status' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('comparisons')
    .update({ case_status: body.case_status })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ comparison: data });
}

export async function DELETE(request, { params }) {
  const { id } = await params;
  const comparison = await authorizeComparison(id);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { error } = await supabase.from('comparisons').delete().eq('id', id);
  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  return Response.json({ ok: true });
}
