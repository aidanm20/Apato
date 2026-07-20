import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';

const VALID_STATUSES = ['contact_first', 'apply', 'schedule_visit', 'save', 'reject', 'not_sure'];

export async function GET(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { data, error } = await supabase
    .from('decision_status')
    .select('*')
    .eq('comparison_id', comparisonId);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  return Response.json({ statuses: data ?? [] });
}

export async function PATCH(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { propertyId, status } = await request.json();
  if (!propertyId || !VALID_STATUSES.includes(status)) {
    return Response.json({ error: 'propertyId and a valid status are required.' }, { status: 400 });
  }

  const { data: property } = await supabase
    .from('comparison_properties')
    .select('id')
    .eq('id', propertyId)
    .eq('comparison_id', comparisonId)
    .maybeSingle();
  if (!property) {
    return Response.json({ error: 'Property not found in this comparison.' }, { status: 404 });
  }

  const { data, error } = await supabase
    .from('decision_status')
    .upsert(
      { comparison_id: comparisonId, property_id: propertyId, status, updated_at: new Date().toISOString() },
      { onConflict: 'property_id' }
    )
    .select()
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  return Response.json({ decisionStatus: data });
}
