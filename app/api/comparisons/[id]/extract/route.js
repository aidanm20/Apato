import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { askClaudeJSON } from '@/lib/anthropic';

const TYPED_FIELDS = [
  'address', 'rent', 'rent_is_estimate', 'sqft', 'beds', 'baths', 'property_type',
  'pet_policy', 'parking_info', 'utilities_included', 'deposit_amount', 'broker_fee',
  'application_fee', 'other_movein_fees', 'lease_term_months', 'image_urls',
];

const EXTRACTION_SYSTEM = `You extract structured rental-listing data from text a user pasted from a listing site.
Only use information present in the text — never invent numbers or amenities.
For any field not stated in the text, omit it (do not guess).`;

function buildPrompt({ sourceUrl, rawText }) {
  return `Listing URL (may be empty): ${sourceUrl ?? '(none provided)'}

Pasted listing text:
"""
${rawText ?? '(none provided)'}
"""

Extract a JSON object with these possible keys (omit any not stated in the text):
address (string), rent (number, monthly), rent_is_estimate (boolean, true if listed as a range or "+"),
sqft (number), beds (number), baths (number), property_type (string, e.g. "studio", "1BR apartment"),
pet_policy (string, describe what's stated, e.g. "cats allowed, no dogs" or "not specified"),
parking_info (string), utilities_included (object mapping utility name to boolean, only for utilities mentioned),
deposit_amount (number), broker_fee (number), application_fee (number),
other_movein_fees (object mapping fee label to number), lease_term_months (number),
image_urls (array of strings, only if image URLs are present in the text).

Also include "missing_fields": an array of field names from the list above that are NOT stated anywhere in the text.`;
}

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { propertyId, sourceUrl, rawText } = await request.json();
  if (!propertyId) {
    return Response.json({ error: 'propertyId is required.' }, { status: 400 });
  }
  if (!rawText || !rawText.trim()) {
    return Response.json({
      error: 'Paste the listing description text along with the link — we don’t scrape pages directly.',
    }, { status: 400 });
  }

  let extracted;
  try {
    extracted = await askClaudeJSON({
      system: EXTRACTION_SYSTEM,
      prompt: buildPrompt({ sourceUrl, rawText }),
      maxTokens: 800,
    });
  } catch (err) {
    return Response.json({ error: `Extraction failed: ${err.message}` }, { status: 502 });
  }

  const updates = { raw_extracted: extracted, updated_at: new Date().toISOString() };
  for (const field of TYPED_FIELDS) {
    if (extracted[field] !== undefined) updates[field] = extracted[field];
  }
  updates.missing_fields = Array.isArray(extracted.missing_fields)
    ? extracted.missing_fields
    : TYPED_FIELDS.filter((f) => extracted[f] === undefined);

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
