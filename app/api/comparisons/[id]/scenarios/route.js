import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';

export async function GET(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { data, error } = await supabase
    .from('scenarios')
    .select('*')
    .eq('comparison_id', comparisonId)
    .order('created_at');

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  return Response.json({ scenarios: data ?? [] });
}

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { name, overrides } = await request.json();
  if (!name?.trim()) {
    return Response.json({ error: 'name is required.' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('scenarios')
    .insert({ comparison_id: comparisonId, name: name.trim(), overrides: overrides ?? {} })
    .select()
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  return Response.json({ scenario: data });
}
