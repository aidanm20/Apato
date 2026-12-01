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
  factStatesFromExtraction,
  tidyExtractedListing,
  sliceBetweenMarkers,
  leaseTermFromText,
  isPlatformApplicationFee,
} from '@/lib/listingSemantics';
import { buildExtractionPrompt } from '@/lib/extractionPrompt';

const TYPED_FIELDS = [
  'address', 'rent', 'rent_is_estimate', 'sqft', 'beds', 'baths', 'property_type',
  'pet_policy', 'parking_info', 'utilities_included', 'deposit_amount', 'broker_fee',
  'application_fee', 'other_movein_fees', 'lease_term_months', 'image_urls',
  'required_fees_status', 'deposit_rule', 'application_fee_basis', 'available_date',
  'listing_updated_at', 'photo_reliability', 'extraction_evidence',
];

// Any unexpected throw would otherwise come back as an HTML 500 page, which the
// client can only report as "unexpected response". Return the real message.
export async function POST(request, context) {
  try {
    return await handleExtract(request, context);
  } catch (err) {
    console.error('extract route failed:', err);
    return Response.json({ error: `Extraction failed: ${err?.message ?? 'unknown error'}` }, { status: 500 });
  }
}

async function handleExtract(request, { params }) {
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

  const prompt = buildExtractionPrompt({ sourceUrl, rawText });
  let extracted;
  let lastErr;
  for (const maxTokens of [3500, 5000]) {
    try {
      extracted = await askClaudeJSON({ system: EXTRACTION_SYSTEM, prompt, maxTokens, temperature: 0, timeoutMs: 60000 });
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (lastErr) {
    return Response.json({ error: `Extraction failed: ${lastErr.message}` }, { status: 502 });
  }

  // A full-page paste includes other listings and site boilerplate. The text
  // regexes in reconcileListingExtraction (utilities, deposit, rent-is-estimate)
  // must only see the main listing. The model gives the first and last few
  // words of that section; slice between them, and fall back to the whole
  // paste if either marker can't be found.
  const excerpt = extracted
    ? sliceBetweenMarkers(rawText, extracted.main_listing_start, extracted.main_listing_end)
    : null;
  if (extracted) {
    delete extracted.main_listing_start;
    delete extracted.main_listing_end;
    delete extracted.main_listing_text;
  }
  const listingText = excerpt ?? rawText;

  // laundry, AC and the open-ended extras live in fact_states, not columns.
  // Pull them out before the column pass so the extras list isn't also dumped
  // into additional_info as an "unknown field".
  tidyExtractedListing(extracted);
  const factUpdates = factStatesFromExtraction(extracted ?? {});
  if (extracted) delete extracted.other_details;

  // Coerce Claude's reply to the column types first ("$2,500" -> 2500) so one
  // unreadable value can't make Postgres reject the whole update.
  const { values: cleaned, rejected: rejectedExtracted } = sanitizeListingFields(extracted);
  const resolved = reconcileListingExtraction({ mapped: cleaned, prose: cleaned, text: listingText });
  // The rental site's own apply fee ("Just $40 for 30 days") isn't the landlord's.
  if (resolved.application_fee != null && isPlatformApplicationFee(resolved.application_fee, rawText)) {
    resolved.application_fee = null;
    resolved.application_fee_basis = null;
  }
  // Backstop: a lease length the listing states outright shouldn't depend on
  // the model noticing it.
  if (resolved.lease_term_months == null) {
    const lease = leaseTermFromText(listingText) ?? leaseTermFromText(rawText);
    if (lease != null) resolved.lease_term_months = lease;
  }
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
  if (leftoverLines.length > 0 || Object.keys(factUpdates).length > 0) {
    const { data: existingRow } = await supabase
      .from('comparison_properties')
      .select('additional_info, fact_states')
      .eq('id', propertyId)
      .eq('comparison_id', comparisonId)
      .single();
    if (leftoverLines.length > 0) {
      updates.additional_info = mergeAdditionalInfo(existingRow?.additional_info, leftoverLines);
    }
    if (Object.keys(factUpdates).length > 0) {
      updates.fact_states = { ...(existingRow?.fact_states ?? {}), ...factUpdates };
    }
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
