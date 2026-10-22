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
  formatLeftoverFieldsForAdditionalInfo,
  mergeAdditionalInfo,
  sanitizeListingFields,
} from '@/lib/listingSemantics';

// Apify sync runs typically take 15-40s (see lib/apify.js), then the Claude
// description pass and the DB write follow. Vercel allows up to 300s on every
// plan with Fluid compute (60s on Hobby without it); 120s leaves room for a
// slow scrape plus the Claude pass.
export const maxDuration = 120;
// Our own budget, kept under maxDuration so we always get to respond with
// JSON instead of the platform killing the function mid-flight.
const ROUTE_BUDGET_MS = 110_000;
// Reserved at the end of the budget for the Supabase read + write(s).
const DB_RESERVE_MS = 8_000;
// Below this much time left, the Claude pass is skipped rather than started.
const MIN_CLAUDE_MS = 8_000;
const MAX_CLAUDE_ATTEMPT_MS = 30_000;

// Plain columns that are worth saving on their own if the full update is
// rejected for some reason we didn't anticipate.
const CORE_FIELDS = [
  'address', 'lat', 'lng', 'rent', 'rent_is_estimate', 'rent_min', 'rent_max', 'floor_plans',
  'sqft', 'beds', 'baths', 'image_urls',
];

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

// Converts the loose prose-extraction reply for laundry (and other boolean
// facts) into the same fact_states shape the structured mapping
// (zillowMapping.js) and the manual PropertyEditor form both use.
function proseFactsToFactStates(proseUpdates) {
  const facts = {};
  if (['in_unit', 'shared', 'none'].includes(proseUpdates.laundry)) {
    facts.laundry = proseUpdates.laundry === 'none'
      ? { status: 'confirmed_absent', value: 'none', source: 'listing' }
      : { status: 'confirmed_present', value: proseUpdates.laundry, source: 'listing' };
  }
  for (const field of FACT_STATE_FIELDS.filter((key) => key !== 'laundry')) {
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

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`timed out after ${Math.round(ms / 1000)}s`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function extractFromDescription(description, structuredCandidates, rawItem, deadline) {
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
laundry (string, one of "in_unit", "shared", "none" — only if the description states which).
For utilities_included, true means explicitly included and false means explicitly tenant-paid/not included; omit unknown utilities.
For “1 mo security”, return deposit_rule with multiplier 1 and never return deposit_amount: 1.
Also return field_evidence as an object mapping each returned field to a short exact supporting phrase.
Omit any field not stated in the text — never guess.`;

  // Covers up to 8+ fields at once (deposit/broker/application fee,
  // other_movein_fees object, pet_policy/parking_info prose,
  // lease_term_months, laundry, amenity booleans + field_evidence
  // quotes) — 700 was tight enough that a listing with lots to say could
  // still truncate the JSON and silently drop every field in the response.
  // Retry once at a materially higher budget before giving up.
  // Each attempt is capped by what's left of the route's time budget, and an
  // attempt isn't started at all once too little remains.
  const attempts = [700, 1400];
  let lastErr;
  for (const maxTokens of attempts) {
    const remaining = deadline - Date.now();
    if (remaining < MIN_CLAUDE_MS) {
      if (!lastErr) {
        console.warn('[scrape] skipped description extraction pass — scrape used up the time budget');
        return { __extractionSkipped: true };
      }
      break;
    }
    try {
      return await withTimeout(
        askClaudeJSON({ system: SCRAPE_SYSTEM, prompt, maxTokens }),
        Math.min(remaining, MAX_CLAUDE_ATTEMPT_MS),
      );
    } catch (err) {
      lastErr = err;
    }
  }
  // Was previously a bare `return {}` — a truncated/malformed JSON reply
  // here used to silently blank out deposit/broker/application fee and
  // lease-term-months together with no trace, making it look like the
  // listing just didn't state them. Log, and return a marker so the caller
  // can surface a visible note in additional_info instead of it being
  // indistinguishable from "not in the listing".
  console.error('[scrape] description extraction pass failed after retry:', lastErr.message);
  return { __extractionFailed: true };
}

function saveUpdates(comparisonId, propertyId, updates) {
  return supabase
    .from('comparison_properties')
    .update(updates)
    .eq('id', propertyId)
    .eq('comparison_id', comparisonId)
    .select()
    .single();
}

export async function POST(request, { params }) {
  const startedAt = Date.now();
  const deadline = startedAt + ROUTE_BUDGET_MS - DB_RESERVE_MS;
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { propertyId, sourceUrl, nickname } = await request.json();
  if (!propertyId || !sourceUrl) {
    return Response.json({ error: 'propertyId and sourceUrl are required.' }, { status: 400 });
  }

  if (!isZillowUrl(sourceUrl)) {
    return Response.json({ error: 'Only Zillow links can be read automatically right now.', fallbackToManualPaste: true }, { status: 422 });
  }

  let rawItem;
  try {
    rawItem = await scrapeZillowListing(sourceUrl, { deadline });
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
  const rawProse = extractionText.length > 0
    ? await extractFromDescription(mapped.description, mapped, rawItem, deadline)
    : {};
  // Coerce Claude's reply to the column types before it's merged ("$2,500"
  // -> 2500); anything unreadable ("Now", "call for details") is kept as a
  // note in additional_info instead of failing the DB write.
  const { values: proseUpdates, rejected: rejectedProse } = sanitizeListingFields(rawProse);
  const resolved = reconcileListingExtraction({ mapped, prose: proseUpdates, text: extractionText });

  const updates = {
    raw_extracted: rawItem,
    scraped_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  if (typeof nickname === 'string' && nickname.trim()) updates.nickname = nickname.trim();
  const typedValues = {};
  for (const field of TYPED_FIELDS) {
    const value = resolved[field];
    if (value !== null && value !== undefined) typedValues[field] = value;
  }
  // Second pass over the final merged values — the structured mapping and
  // reconcile step can produce odd shapes too, and this is the last stop
  // before Postgres.
  const { values: safeTypedValues, rejected: rejectedResolved } = sanitizeListingFields(typedValues);
  Object.assign(updates, safeTypedValues);
  updates.missing_fields = missingListingFields(TYPED_FIELDS, updates);

  // air_conditioning/laundry live in fact_states, not a plain column — merge onto
  // whatever's already there (e.g. a previously user-confirmed commute time)
  // instead of overwriting it. Only touch fact_states at all if we actually
  // found something new.
  const proseFacts = proseFactsToFactStates(proseUpdates);
  const factUpdates = {};
  for (const field of FACT_STATE_FIELDS) {
    // Laundry: the description is about this unit, while Zillow's structured
    // laundry tags are often building-wide, so an explicit description
    // statement ("shared laundry in basement") wins. Other facts keep the
    // structured value first.
    const value = field === 'laundry'
      ? proseFacts[field] ?? mapped[field]
      : mapped[field] ?? proseFacts[field];
    if (value) factUpdates[field] = value;
  }

  // Fields that lost their manual edit box in PropertyEditor (broker fee,
  // application fee, utilities, commute mentions) still populate their
  // normal columns above — this just also mirrors them into additional_info
  // so a user without a dedicated box can still see them. Anything the
  // Claude pass returned that maps to no known field at all lands here too,
  // as the general fallback net.
  const leftoverLines = [
    ...formatLeftoverFieldsForAdditionalInfo({ resolved, proseRaw: proseUpdates }),
    ...rejectedProse,
    ...rejectedResolved,
  ];
  if (proseUpdates.__extractionFailed || proseUpdates.__extractionSkipped) {
    leftoverLines.push("Some details from this listing's description couldn't be auto-read this time — check the original listing for anything missing above.");
  }

  let existingRow = null;
  if (Object.keys(factUpdates).length > 0 || leftoverLines.length > 0) {
    ({ data: existingRow } = await supabase
      .from('comparison_properties')
      .select('fact_states, additional_info')
      .eq('id', propertyId)
      .eq('comparison_id', comparisonId)
      .single());
  }
  if (Object.keys(factUpdates).length > 0) {
    updates.fact_states = { ...(existingRow?.fact_states ?? {}), ...factUpdates };
  }
  if (leftoverLines.length > 0) {
    updates.additional_info = mergeAdditionalInfo(existingRow?.additional_info, leftoverLines);
  }

  let { data, error } = await saveUpdates(comparisonId, propertyId, updates);

  if (error && referencesMissingOptionalColumn(error)) {
    ({ data, error } = await saveUpdates(comparisonId, propertyId, stripUnsupportedOptionalListingFields(updates)));
  }

  // Last resort: something in the full update was still rejected. Save the
  // basics rather than throwing away the whole scrape — the user can fill the
  // rest in from the original listing.
  if (error) {
    console.error(`[scrape] full update rejected for property ${propertyId}, saving core fields only:`, error);
    const coreUpdates = {
      raw_extracted: updates.raw_extracted,
      updated_at: updates.updated_at,
      ...(updates.nickname ? { nickname: updates.nickname } : {}),
      ...Object.fromEntries(CORE_FIELDS.filter((f) => updates[f] !== undefined).map((f) => [f, updates[f]])),
    };
    coreUpdates.missing_fields = missingListingFields(TYPED_FIELDS, coreUpdates);
    ({ data, error } = await saveUpdates(comparisonId, propertyId, coreUpdates));
  }

  if (error) {
    return Response.json({ error: `Couldn't save this listing: ${error.message}` }, { status: 500 });
  }

  return Response.json({ property: data, scraped: true });
}
