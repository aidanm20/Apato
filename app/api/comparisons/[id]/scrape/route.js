import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import {
  isZillowUrl,
  scrapeZillowListing,
  ScraperNotConfiguredError,
  ScraperTimeoutError,
  ScraperHttpError,
} from '@/lib/apify';
import { normalizeZillowDetail } from '@/lib/zillowMapping';
import { askClaudeJSON } from '@/lib/anthropic';
import { SCRAPE_SYSTEM } from '@/lib/prompts';

// Apify sync runs typically take 15-40s (see lib/apify.js). Raise the
// function's allowed execution time well above that — requires a Vercel plan
// above Hobby, which hard-caps every function at 10s regardless of this
// setting.
export const maxDuration = 60;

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
      system: SCRAPE_SYSTEM,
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
    console.error(`[scrape] failed for comparison ${comparisonId}, property ${propertyId}:`, err);

    if (err instanceof ScraperNotConfiguredError) {
      return Response.json({ error: 'Scraping isn\'t configured on the server.', fallbackToManualPaste: true }, { status: 502 });
    }
    if (err instanceof ScraperTimeoutError) {
      return Response.json({ error: 'This listing took too long to load. Please try again or paste it manually.', fallbackToManualPaste: true }, { status: 504 });
    }
    if (err instanceof ScraperHttpError) {
      return Response.json({ error: `Zillow scrape failed (HTTP ${err.status}). Please try again or paste it manually.`, fallbackToManualPaste: true }, { status: 502 });
    }
    return Response.json({ error: `Scrape failed: ${err.message}`, fallbackToManualPaste: true }, { status: 502 });
  }

  if (!rawItem) {
    return Response.json({
      error: "Zillow didn't return a listing for this URL — it may be delisted or invalid.",
      fallbackToManualPaste: true,
    }, { status: 502 });
  }

  const mapped = normalizeZillowDetail(rawItem);
  const populatedFieldCount = TYPED_FIELDS.filter((f) => mapped[f] != null).length;
  if (populatedFieldCount <= 2) {
    // Almost everything came back null — likely means Apify's actor returned
    // a JSON shape zillowMapping.js doesn't recognize (Zillow/actor changed).
    console.warn(`[scrape] listing for ${sourceUrl} mapped to only ${populatedFieldCount}/${TYPED_FIELDS.length} fields — possible actor output shape drift. raw keys: ${Object.keys(rawItem).join(', ')}`);
  }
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
