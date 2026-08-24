import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';

const EDITABLE_FIELDS = [
  'nickname', 'address', 'lat', 'lng', 'rent', 'rent_is_estimate', 'sqft', 'beds', 'baths',
  'property_type', 'pet_policy', 'parking_info', 'utilities_included',
  'utility_cost_overrides',
  'deposit_amount', 'broker_fee', 'application_fee', 'other_movein_fees',
  'required_fees_status', 'deposit_rule', 'application_fee_basis', 'available_date',
  'listing_updated_at', 'photo_reliability', 'extraction_evidence', 'additional_info',
  'lease_term_months', 'image_urls', 'missing_fields', 'user_confirmed',
  'fact_states',
];

const OPTIONAL_LISTING_SEMANTIC_FIELDS = [
  'required_fees_status', 'deposit_rule', 'application_fee_basis', 'available_date',
  'listing_updated_at', 'photo_reliability', 'extraction_evidence', 'additional_info',
];

function referencesMissingOptionalColumn(error) {
  if (!['42703', 'PGRST204'].includes(error?.code)) return false;
  return OPTIONAL_LISTING_SEMANTIC_FIELDS.some((field) => error.message?.includes(field));
}

function updateProperty(comparisonId, propertyId, updates) {
  return supabase
    .from('comparison_properties')
    .update(updates)
    .eq('id', propertyId)
    .eq('comparison_id', comparisonId)
    .select()
    .single();
}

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

  let { data, error } = await updateProperty(comparisonId, propertyId, updates);

  // Keep confirmation usable while migration 0009 is being rolled out. The
  // semantic fields start persisting automatically as soon as the columns exist.
  if (error && referencesMissingOptionalColumn(error)) {
    const compatibleUpdates = { ...updates };
    for (const field of OPTIONAL_LISTING_SEMANTIC_FIELDS) delete compatibleUpdates[field];
    ({ data, error } = await updateProperty(comparisonId, propertyId, compatibleUpdates));
  }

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
