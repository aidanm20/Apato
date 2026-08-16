import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';

const EDITABLE_FIELDS = [
  'nickname', 'address', 'lat', 'lng', 'rent', 'rent_is_estimate', 'sqft', 'beds', 'baths',
  'property_type', 'pet_policy', 'parking_info', 'utilities_included',
  'utility_cost_overrides',
  'deposit_amount', 'broker_fee', 'application_fee', 'other_movein_fees',
  'lease_term_months', 'image_urls', 'missing_fields', 'user_confirmed',
  'fact_states',
];

export async function PATCH(request, { params }) {
  const { id: comparisonId, propertyId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const body = await request.json();
  const updates = { updated_at: new Date().toISOString() };
  for (const field of EDITABLE_FIELDS) {
    if (body[field] !== undefined) updates[field] = body[field];
  }

  const { data, error } = await supabase
    .from('comparison_properties')
    .update(updates)
    .eq('id', propertyId)
    .eq('comparison_id', comparisonId)
    .select()
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ property: data });
}

export async function DELETE(request, { params }) {
  const { id: comparisonId, propertyId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { error } = await supabase
    .from('comparison_properties')
    .delete()
    .eq('id', propertyId)
    .eq('comparison_id', comparisonId);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ ok: true });
}
