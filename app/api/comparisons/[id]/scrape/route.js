import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { isZillowUrl, scrapeZillowListing } from '@/lib/apify';
import { normalizeZillowDetail } from '@/lib/zillowMapping';
import { askClaudeJSON } from '@/lib/anthropic';

const TYPED_FIELDS = [
  'address', 'lat', 'lng', 'rent', 'rent_is_estimate', 'sqft', 'beds', 'baths',
  'property_type', 'pet_policy', 'parking_info', 'utilities_included', 'deposit_amount',
  'broker_fee', 'application_fee', 'other_movein_fees', 'lease_term_months', 'image_urls',
];

// Fields structured Zillow data essentially never has — worth a Claude pass
// over the free-text description if we're still missing them after mapping.
const PROSE_ONLY_FIELDS = [
  'pet_policy', 'parking_info', 'utilities_included', 'deposit_amount',
  'broker_fee', 'application_fee', 'other_movein_fees', 'lease_term_months',
];

async function extractFromDescription(description, alreadyKnown) {
  const stillMissing = PROSE_ONLY_FIELDS.filter((f) => alreadyKnown[f] == null);
  if (stillMissing.length === 0) return {};

  const prompt = `Listing description:
"""
${description}
"""

The following facts are already known — do NOT re-derive them: ${TYPED_FIELDS.filter((f) => alreadyKnown[f] != null).join(', ') || 'none'}.

Extract ONLY these still-unknown fields if the description states them: ${stillMissing.join(', ')}.
pet_policy (string), parking_info (string), utilities_included (object mapping utility name to boolean),
deposit_amount (number), broker_fee (number), application_fee (number),
other_movein_fees (object mapping fee label to number), lease_term_months (number).
Omit any field not stated in the text — never guess.`;

  try {
    return await askClaudeJSON({
      system: 'You extract only explicitly-stated rental lease facts from a listing description. Never invent values.',
      prompt,
      maxTokens: 400,
    });
  } catch {
    return {};
  }
}

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { propertyId, sourceUrl } = await request.json();
  if (!propertyId || !sourceUrl) {
    return Response.json({ error: 'propertyId and sourceUrl are required.' }, { status: 400 });
  }

  if (!isZillowUrl(sourceUrl)) {
    return Response.json({ error: 'Not a Zillow URL.', fallbackToManualPaste: true }, { status: 422 });
  }

  let rawItem;
  try {
    rawItem = await scrapeZillowListing(sourceUrl);
  } catch (err) {
    return Response.json({ error: `Scrape failed: ${err.message}`, fallbackToManualPaste: true }, { status: 502 });
  }

  if (!rawItem) {
    return Response.json({
      error: 'Scraping unavailable or returned nothing for this listing.',
      fallbackToManualPaste: true,
    }, { status: 502 });
  }

  const mapped = normalizeZillowDetail(rawItem);
  const proseUpdates = mapped.description
    ? await extractFromDescription(mapped.description, mapped)
    : {};

  const updates = { raw_extracted: rawItem, updated_at: new Date().toISOString() };
  for (const field of TYPED_FIELDS) {
    const value = mapped[field] ?? proseUpdates[field];
    if (value !== null && value !== undefined) updates[field] = value;
  }
  updates.missing_fields = TYPED_FIELDS.filter((f) => updates[f] == null);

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

  return Response.json({ property: data, scraped: true });
}
