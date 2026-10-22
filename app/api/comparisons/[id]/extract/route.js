import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { askClaudeJSON } from '@/lib/anthropic';
import { EXTRACTION_SYSTEM } from '@/lib/prompts';
import {
  missingListingFields,
  reconcileListingExtraction,
  referencesMissingOptionalColumn,
  stripUnsupportedOptionalListingFields,
  formatLeftoverFieldsForAdditionalInfo,
  mergeAdditionalInfo,
  sanitizeListingFields,
} from '@/lib/listingSemantics';

const TYPED_FIELDS = [
  'address', 'rent', 'rent_is_estimate', 'sqft', 'beds', 'baths', 'property_type',
  'pet_policy', 'parking_info', 'utilities_included', 'deposit_amount', 'broker_fee',
  'application_fee', 'other_movein_fees', 'lease_term_months', 'image_urls',
  'required_fees_status', 'deposit_rule', 'application_fee_basis', 'available_date',
  'listing_updated_at', 'photo_reliability', 'extraction_evidence',
];

function buildPrompt({ sourceUrl, rawText }) {
  return `Listing URL (may be empty): ${sourceUrl ?? '(none provided)'}

Pasted listing text:
"""
${rawText ?? '(none provided)'}
"""

Extract a JSON object with these possible keys (omit any not stated in the text):
address (string), rent (number, monthly), rent_is_estimate (boolean, true only for “starting at”, “from”, a range, or "+"; “fees may apply” alone does not make base rent an estimate),
sqft (number), beds (number), baths (number), property_type (string, e.g. "studio", "1BR apartment"),
pet_policy (string, describe what's stated, e.g. "cats allowed, no dogs" or "not specified"),
parking_info (string), utilities_included (object mapping utility name to boolean, only for utilities mentioned),
deposit_amount (currency amount only), deposit_rule ({ "type": "months_of_rent", "multiplier": number }),
broker_fee (number), application_fee (number), application_fee_basis ("per_applicant" or "per_household"),
other_movein_fees (object mapping fee label to number), lease_term_months (number),
required_fees_status ("unconfirmed" when required/additional fees may apply),
available_date (YYYY-MM-DD), listing_updated_at (ISO date-time),
photo_reliability ("representative" when photos are not of the exact unit),
image_urls (array of strings, only if image URLs are present in the text).

For utilities_included, true means explicitly included and false means explicitly tenant-paid/not included; omit utilities the text does not address.
For “1 mo security”, return deposit_rule with multiplier 1 and never deposit_amount: 1.
Also return field_evidence as an object mapping each returned field to a short exact supporting phrase.

Also include "missing_fields": an array of field names from the list above that are NOT stated anywhere in the text.`;
}

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { propertyId, sourceUrl, rawText, nickname } = await request.json();
  if (!propertyId) {
    return Response.json({ error: 'propertyId is required.' }, { status: 400 });
  }
  if (!rawText || !rawText.trim()) {
    return Response.json({
      error: 'Paste the listing description text along with the link — we don’t scrape pages directly.',
    }, { status: 400 });
  }

  const prompt = buildPrompt({ sourceUrl, rawText });
  let extracted;
  let lastErr;
  for (const maxTokens of [800, 1500]) {
    try {
      extracted = await askClaudeJSON({ system: EXTRACTION_SYSTEM, prompt, maxTokens });
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (lastErr) {
    return Response.json({ error: `Extraction failed: ${lastErr.message}` }, { status: 502 });
  }

  // Coerce Claude's reply to the column types first ("$2,500" -> 2500) so one
  // unreadable value can't make Postgres reject the whole update.
  const { values: cleaned, rejected: rejectedExtracted } = sanitizeListingFields(extracted);
  const resolved = reconcileListingExtraction({ mapped: cleaned, prose: cleaned, text: rawText });
  const updates = {
    raw_extracted: extracted,
    scraped_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  if (typeof nickname === 'string' && nickname.trim()) updates.nickname = nickname.trim();
  const typedValues = {};
  for (const field of TYPED_FIELDS) {
    if (resolved[field] !== undefined) typedValues[field] = resolved[field];
  }
  const { values: safeTypedValues, rejected: rejectedResolved } = sanitizeListingFields(typedValues);
  Object.assign(updates, safeTypedValues);
  updates.missing_fields = missingListingFields(TYPED_FIELDS, updates);

  // Fields that lost their manual edit box in PropertyEditor (broker fee,
  // application fee, utilities) still populate their normal columns above —
  // this just also mirrors them into additional_info, plus anything else
  // Claude extracted that maps to no known field at all.
  const leftoverLines = [
    ...formatLeftoverFieldsForAdditionalInfo({ resolved, proseRaw: cleaned }),
    ...rejectedExtracted,
    ...rejectedResolved,
  ];
  if (leftoverLines.length > 0) {
    const { data: existingRow } = await supabase
      .from('comparison_properties')
      .select('additional_info')
      .eq('id', propertyId)
      .eq('comparison_id', comparisonId)
      .single();
    updates.additional_info = mergeAdditionalInfo(existingRow?.additional_info, leftoverLines);
  }

  let { data, error } = await supabase
    .from('comparison_properties')
    .update(updates)
    .eq('id', propertyId)
    .eq('comparison_id', comparisonId)
    .select()
    .single();

  if (error && referencesMissingOptionalColumn(error)) {
    ({ data, error } = await supabase
      .from('comparison_properties')
      .update(stripUnsupportedOptionalListingFields(updates))
      .eq('id', propertyId)
      .eq('comparison_id', comparisonId)
      .select()
      .single());
  }

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ property: data });
}
