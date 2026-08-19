import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import {
  isZillowUrl,
  scrapeZillowListing,
  ScraperNotConfiguredError,
  ScraperTimeoutError,
  ScraperHttpError,
} from '@/lib/apify';
import { normalizeZillowDetail, extractLabeledFactsText } from '@/lib/zillowMapping';
import { askClaudeJSON } from '@/lib/anthropic';
import { SCRAPE_SYSTEM } from '@/lib/prompts';
import { LISTING_EXTRACTABLE_FACT_KEYS } from '@/lib/requirementVerification';
import {
  missingListingFields,
  reconcileListingExtraction,
  referencesMissingOptionalColumn,
  stripUnsupportedOptionalListingFields,
} from '@/lib/listingSemantics';

// Apify sync runs typically take 15-40s (see lib/apify.js). Raise the
// function's allowed execution time well above that — requires a Vercel plan
// above Hobby, which hard-caps every function at 10s regardless of this
// setting.
export const maxDuration = 60;

const TYPED_FIELDS = [
  'address', 'lat', 'lng', 'rent', 'rent_is_estimate', 'rent_min', 'rent_max', 'floor_plans',
  'sqft', 'beds', 'baths', 'property_type', 'pet_policy', 'parking_info', 'utilities_included',
  'deposit_amount', 'broker_fee', 'application_fee', 'other_movein_fees', 'lease_term_months',
  'required_fees_status', 'deposit_rule', 'application_fee_basis', 'available_date',
  'listing_updated_at', 'photo_reliability', 'extraction_evidence',
  'image_urls', 'amenities',
];

// Not plain columns — these live in the fact_states jsonb column (same shape
// the manual PropertyEditor form writes), so they're merged separately below
// instead of flowing through the TYPED_FIELDS loop.
const FACT_STATE_FIELDS = LISTING_EXTRACTABLE_FACT_KEYS;

// Fields structured Zillow data essentially never has — worth a Claude pass
// over the free-text description if we're still missing them after mapping.
// Description text alone often misses fee/lease-term mentions that Zillow
// puts in adjacent free-text blocks instead — pull those in too so the
// Claude pass has the best shot at finding them.
function buildExtractionText(description, rawItem) {
  const extras = [
    ...(Array.isArray(rawItem?.specialOffers)
      ? rawItem.specialOffers.map((o) => o?.description).filter(Boolean)
      : []),
    rawItem?.buildingAttributes?.leaseLengths,
    // "at a glance" fact cards ("Deposit & fees", "One-time fees", "Laundry",
    // "Parking") — free text with no fixed format, so we hand it to Claude
    // rather than regex-parsing it ourselves.
    ...(rawItem ? extractLabeledFactsText(rawItem) : []),
  ].filter(Boolean);
  const base = description || '';
  return extras.length > 0 ? `${base}\n\n${extras.join('\n')}`.trim() : base;
}

// Converts the loose prose-extraction reply for elevator/laundry into the
// same fact_states shape the structured mapping (zillowMapping.js) and the
// manual PropertyEditor form both use.
function proseFactsToFactStates(proseUpdates) {
  const facts = {};
  if (typeof proseUpdates.elevator === 'boolean') {
    facts.elevator = proseUpdates.elevator
      ? { status: 'confirmed_present', value: true, source: 'listing' }
      : { status: 'confirmed_absent', value: false, source: 'listing' };
  }
  if (['in_unit', 'shared', 'none'].includes(proseUpdates.laundry)) {
    facts.laundry = proseUpdates.laundry === 'none'
      ? { status: 'confirmed_absent', value: 'none', source: 'listing' }
      : { status: 'confirmed_present', value: proseUpdates.laundry, source: 'listing' };
  }
  for (const field of FACT_STATE_FIELDS.filter((key) => !['elevator', 'laundry'].includes(key))) {
    if (typeof proseUpdates[field] !== 'boolean') continue;
    facts[field] = {
      status: proseUpdates[field] ? 'confirmed_present' : 'confirmed_absent',
      value: proseUpdates[field],
      source: 'listing',
    };
  }
  if (facts.central_ac?.value === true && !facts.air_conditioning) {
    facts.air_conditioning = { ...facts.central_ac };
  }
  return facts;
}

async function extractFromDescription(description, structuredCandidates, rawItem) {
  const prompt = `Listing description:
"""
${buildExtractionText(description, rawItem)}
"""

Structured scraper candidates (these may be incomplete, generic, stale, or contradicted by the prose):
${JSON.stringify(Object.fromEntries(TYPED_FIELDS.map((field) => [field, structuredCandidates[field]]).filter(([, value]) => value != null)), null, 2)}

Independently extract any explicitly stated fields below. Do not copy a structured candidate unless the prose supports it. More specific prose such as “garages for rent” is useful even when a generic candidate says “Contact manager”.
pet_policy (string), parking_info (string), utilities_included (object mapping utility name to boolean),
deposit_amount (currency amount only), deposit_rule ({ "type": "months_of_rent", "multiplier": number }),
broker_fee (number), application_fee (number), application_fee_basis ("per_applicant" or "per_household"),
  other_movein_fees (object mapping fee label to number), lease_term_months (number),
  required_fees_status ("unconfirmed" only when required/additional fees may apply),
  available_date (YYYY-MM-DD), listing_updated_at (ISO date-time when stated),
  photo_reliability ("representative" when photos are not of the exact unit),
  dishwasher (boolean), outdoor_space (boolean), central_ac (boolean), air_conditioning (boolean),
  secure_entry (boolean), building_gym (boolean), storage (boolean), home_office_space (boolean),
  below_grade (boolean), pool (boolean), hot_tub (boolean), bike_storage (boolean),
  package_service (boolean), business_center (boolean), rooftop_deck (boolean),
  private_outdoor_space (boolean), hardwood_floors (boolean).
  For boolean fields, only return false when the text explicitly confirms absence.
elevator (boolean — true only if the description confirms the building has one),
laundry (string, one of "in_unit", "shared", "none" — only if the description states which).
For utilities_included, true means explicitly included and false means explicitly tenant-paid/not included; omit unknown utilities.
For “1 mo security”, return deposit_rule with multiplier 1 and never return deposit_amount: 1.
Also return field_evidence as an object mapping each returned field to a short exact supporting phrase.
Omit any field not stated in the text — never guess.`;

  try {
    return await askClaudeJSON({
      system: SCRAPE_SYSTEM,
      prompt,
      // Covers up to 8 fields at once (deposit/broker/application fee,
      // other_movein_fees object, pet_policy/parking_info prose,
      // lease_term_months, elevator, laundry) — 450 was tight enough that a
      // verbose pet_policy/parking_info value could truncate the JSON and
      // silently drop every other field in the same response.
      maxTokens: 700,
    });
  } catch (err) {
    // Was previously a bare `return {}` — a truncated/malformed JSON reply
    // here used to silently blank out deposit/broker/application fee and
    // lease-term-months together with no trace, making it look like the
    // listing just didn't state them. Log so a real failure is at least
    // diagnosable instead of indistinguishable from "not in the listing".
    console.error('[scrape] description extraction pass failed:', err.message);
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
  // Run the Claude pass even without a description — a listing can still
  // have useful free text in atAGlanceFacts/specialOffers (fed in via
  // buildExtractionText) with no `description` field set at all.
  const extractionText = buildExtractionText(mapped.description, rawItem);
  const proseUpdates = extractionText.length > 0
    ? await extractFromDescription(mapped.description, mapped, rawItem)
    : {};
  const resolved = reconcileListingExtraction({ mapped, prose: proseUpdates, text: extractionText });

  const updates = {
    raw_extracted: rawItem,
    scraped_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  for (const field of TYPED_FIELDS) {
    const value = resolved[field];
    if (value !== null && value !== undefined) updates[field] = value;
  }
  updates.missing_fields = missingListingFields(TYPED_FIELDS, updates);

  // elevator/laundry live in fact_states, not a plain column — merge onto
  // whatever's already there (e.g. a previously user-confirmed commute time)
  // instead of overwriting it. Only touch fact_states at all if we actually
  // found something new.
  const proseFacts = proseFactsToFactStates(proseUpdates);
  const factUpdates = {};
  for (const field of FACT_STATE_FIELDS) {
    const value = mapped[field] ?? proseFacts[field];
    if (value) factUpdates[field] = value;
  }
  if (Object.keys(factUpdates).length > 0) {
    const { data: existing } = await supabase
      .from('comparison_properties')
      .select('fact_states')
      .eq('id', propertyId)
      .eq('comparison_id', comparisonId)
      .single();
    updates.fact_states = { ...(existing?.fact_states ?? {}), ...factUpdates };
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

  return Response.json({ property: data, scraped: true });
}
