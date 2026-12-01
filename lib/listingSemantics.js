import { LISTING_EXTRACTABLE_FACT_KEYS } from './requirementVerification';

// The lookaheads keep appliance/fuel mentions ("electric stove included",
// "gas range", "gas heat") from reading as the utility bill being included,
// and plain `water` skips "hot water" / "water heater" so those don't also
// mark cold water as covered.
const UTILITY_ALIASES = {
  heat: /\bheat(?:ing)?\b/i,
  hot_water: /\bhot\s*water\b/i,
  electricity: /\belectric(?:ity)?\b(?!\s*(?:stove|range|oven|cooktop|heat(?:ing)?|fireplace|appliances?|car|vehicle|charg(?:er|ing)))/i,
  gas: /\bgas\b(?!\s*(?:stove|range|oven|cooktop|grill|fireplace|appliances?|dryer|hook-?ups?|heat(?:ing)?))/i,
  water: /(?<!\bhot\s*)\bwater\b(?!\s*heater)/i,
  internet: /\b(?:internet|wi-?fi)\b/i,
};

function isoDate(value) {
  if (!value) return null;
  const parsed = new Date(`${value.replace(',', '')} UTC`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

function isoDateTime(value) {
  if (!value) return null;
  const normalized = value
    .replace(/\bat\b/i, ' ')
    .replace(/(\d)(am|pm)\b/i, '$1 $2');
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function explicitUtilities(text) {
  const result = {};
  const evidence = {};
  const includedSegments = String(text).match(/[^.\n]{0,100}\bincluded\b[^.\n]{0,30}/gi) ?? [];
  const tenantPaidSegments = String(text).match(/[^.\n]{0,80}(?:not included|tenant pays?|paid by tenant|\/\s*(?:var(?:y|ies)|vaies)|variable)[^.\n]{0,30}/gi) ?? [];

  for (const [key, pattern] of Object.entries(UTILITY_ALIASES)) {
    const included = includedSegments.find((segment) => pattern.test(segment));
    if (included) {
      result[key] = true;
      evidence[key] = included.trim();
    }
    const tenantPaid = tenantPaidSegments.find((segment) => pattern.test(segment));
    if (tenantPaid) {
      result[key] = false;
      evidence[key] = tenantPaid.trim();
    }
  }
  return { values: result, evidence };
}

function depositFromText(text, rent) {
  const match = String(text).match(/(\d+(?:\.\d+)?)\s*(?:mo(?:nth)?s?\.?)\s+(?:of\s+rent\s+)?(?:security|security\s+deposit)/i)
    ?? String(text).match(/(?:security|security\s+deposit)[^\n.]{0,30}?(\d+(?:\.\d+)?)\s*(?:mo(?:nth)?s?\.?)/i);
  if (!match) return {};
  const multiplier = Number(match[1]);
  if (!Number.isFinite(multiplier) || multiplier <= 0) return {};
  return {
    deposit_rule: {
      type: 'months_of_rent',
      multiplier,
      evidence: match[0].trim(),
    },
    ...(Number.isFinite(Number(rent)) ? { deposit_amount: Number(rent) * multiplier } : {}),
  };
}

function parkingFromText(text) {
  const match = String(text).match(/(?:garage|garages|garage parking)[^\n.]{0,30}(?:for rent|available for (?:an )?(?:extra )?fee)/i);
  if (!match) return {};
  const amount = match[0].match(/\$\s*([\d,]+)(?:\s*\/\s*(?:mo|month)|\s+per\s+month)/i);
  return {
    parking_info: amount
      ? `Garage parking available for $${Number(amount[1].replace(/,/g, '')).toLocaleString('en-US')}/month`
      : 'Garage parking available for rent; fee not listed',
    parking_evidence: match[0].trim(),
  };
}

export function extractListingSemantics(text, rent = null) {
  const source = String(text ?? '');
  const utilities = explicitUtilities(source);
  const deposit = depositFromText(source, rent);
  const parking = parkingFromText(source);
  const availability = source.match(/\bAvailable(?:\s+[A-Z][a-z]{2,8})?\s+([A-Z][a-z]{2,8}\s+\d{1,2},?\s+\d{4})/);
  const listingUpdated = source.match(/Listing updated:\s*([^\n]+)/i);
  const applicationFeeBasis = /(?:\bpp\b|per\s+(?:person|applicant))/i.test(source)
    && /(?:credit|application|screening)[^\n]{0,30}(?:fee|check)|(?:fee|check)[^\n]{0,30}(?:credit|application|screening)/i.test(source)
    ? 'per_applicant'
    : null;
  const perApplicantFee = source.match(/\$?\s*(\d+(?:\.\d{1,2})?)\s*(?:pp\b|per\s+(?:person|applicant))[^\n]{0,40}(?:credit|application|screening)[^\n]{0,20}(?:fee|check)/i);
  const requiredFeesStatus = /price may not include required fees|required fees? may apply|fees? may apply/i.test(source)
    ? 'unconfirmed'
    : null;
  const photoReliability = /picture not exact|photos? (?:are )?(?:of|from) (?:another|a different)|representative photos?|similar unit/i.test(source)
    ? 'representative'
    : null;

  return {
    utilities_included: utilities.values,
    utility_evidence: utilities.evidence,
    ...deposit,
    ...parking,
    required_fees_status: requiredFeesStatus,
    application_fee_basis: applicationFeeBasis,
    application_fee: perApplicantFee ? Number(perApplicantFee[1]) : null,
    available_date: isoDate(availability?.[1]),
    listing_updated_at: isoDateTime(listingUpdated?.[1]),
    photo_reliability: photoReliability,
  };
}

function isWeakParking(value) {
  return !value || /^(?:contact (?:manager|agent)|ask (?:manager|agent)|not specified|details unavailable)$/i.test(String(value).trim());
}

function isWeakPetPolicy(value) {
  return !value || /^(?:allowed \(details not specified\)|not specified|contact (?:manager|agent))$/i.test(String(value).trim());
}

// Prefers the longer/more specific prose value when the structured one is a
// generic placeholder — same rule parking already used.
function preferSpecificText(mappedValue, proseValue, isWeak) {
  if (!proseValue) return mappedValue ?? null;
  if (isWeak(mappedValue) || String(proseValue).length > String(mappedValue ?? '').length) return proseValue;
  return mappedValue;
}

function dollarAmount(text) {
  const n = Number(String(text).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

const MONEY = String.raw`\$\s*([\d,]+(?:\.\d+)?)`;

// Decides the "starting at" flag from price wording, but only wording that is
// about the rent itself. The text also carries fee/parking lines ("$100-$200
// pet fee", "parking $150/mo") that must not flip the rent's flag. Without a
// known rent there's nothing to anchor to, so any price wording counts.
function rentEstimateFromText(text, rent) {
  const source = String(text ?? '');
  const hasRent = Number.isFinite(Number(rent)) && rent !== null && rent !== '';
  const rentNumber = Number(rent);
  const isRent = (amount) => !hasRent || amount === rentNumber;

  const ranges = [...source.matchAll(new RegExp(`${MONEY}\\s*(?:-|–|to)\\s*${MONEY}`, 'gi'))];
  if (ranges.some((m) => {
    const lo = dollarAmount(m[1]);
    const hi = dollarAmount(m[2]);
    return lo !== hi && (!hasRent || (rentNumber >= lo && rentNumber <= hi));
  })) return true;

  const startingAt = [...source.matchAll(new RegExp(`\\b(?:starting at|from)\\s*${MONEY}`, 'gi'))];
  const plus = [...source.matchAll(new RegExp(`${MONEY}\\s*\\+`, 'gi'))];
  if ([...startingAt, ...plus].some((m) => isRent(dollarAmount(m[1])))) return true;

  const fixed = [...source.matchAll(new RegExp(`${MONEY}\\s*\\/\\s*(?:mo|month)\\b`, 'gi'))];
  if (fixed.some((m) => isRent(dollarAmount(m[1])))) return false;

  return null;
}

export function reconcileListingExtraction({ mapped = {}, prose = {}, text = '' }) {
  const semantic = extractListingSemantics(text, mapped.rent ?? prose.rent);
  const mappedUtilities = mapped.utilities_included ?? {};
  const proseUtilities = prose.utilities_included && typeof prose.utilities_included === 'object'
    ? prose.utilities_included
    : {};
  const everyUtilityMarkedIncluded = Object.keys(UTILITY_ALIASES)
    .every((key) => mappedUtilities[key] === true);
  const proseContradictsIncluded = [...Object.values(proseUtilities), ...Object.values(semantic.utilities_included)]
    .some((value) => value === false);
  const trustedMappedUtilities = everyUtilityMarkedIncluded && proseContradictsIncluded
    ? {}
    : mappedUtilities;
  const utilities = {
    ...trustedMappedUtilities,
    ...proseUtilities,
    ...semantic.utilities_included,
  };
  const utilityValue = Object.keys(utilities).length ? utilities : null;
  const parkingInfo = semantic.parking_info
    ?? preferSpecificText(mapped.parking_info, prose.parking_info, isWeakParking);
  const petPolicy = preferSpecificText(mapped.pet_policy, prose.pet_policy, isWeakPetPolicy);
  const depositRule = semantic.deposit_rule ?? prose.deposit_rule ?? mapped.deposit_rule ?? null;
  const depositAmount = semantic.deposit_amount
    ?? (depositRule?.type === 'months_of_rent' && Number.isFinite(Number(mapped.rent ?? prose.rent))
      ? Number(mapped.rent ?? prose.rent) * Number(depositRule.multiplier)
      : mapped.deposit_amount ?? prose.deposit_amount ?? null);
  const rentIsEstimate = rentEstimateFromText(text, mapped.rent ?? prose.rent)
    ?? mapped.rent_is_estimate ?? prose.rent_is_estimate ?? false;

  // Prose only fills fields the structured scrape left empty — it used to be
  // spread over `mapped` wholesale, so a vaguer description-derived value
  // replaced a precise structured one. Empty strings count as "not stated".
  const isBlank = (value) => value === undefined || value === null || value === '';
  const proseFill = Object.fromEntries(
    Object.entries(prose).filter(([key, value]) => !isBlank(value) && isBlank(mapped[key]))
  );

  return {
    ...mapped,
    ...proseFill,
    parking_info: parkingInfo ?? null,
    pet_policy: petPolicy ?? null,
    utilities_included: utilityValue,
    deposit_rule: depositRule,
    deposit_amount: depositAmount,
    rent_is_estimate: rentIsEstimate,
    required_fees_status: semantic.required_fees_status ?? mapped.required_fees_status ?? prose.required_fees_status ?? null,
    application_fee_basis: semantic.application_fee_basis ?? mapped.application_fee_basis ?? prose.application_fee_basis ?? null,
    application_fee: semantic.application_fee ?? mapped.application_fee ?? prose.application_fee ?? null,
    available_date: semantic.available_date ?? mapped.available_date ?? prose.available_date ?? null,
    listing_updated_at: semantic.listing_updated_at ?? mapped.listing_updated_at ?? prose.listing_updated_at ?? null,
    photo_reliability: semantic.photo_reliability ?? mapped.photo_reliability ?? prose.photo_reliability ?? null,
    extraction_evidence: {
      ...(mapped.extraction_evidence ?? {}),
      ...(prose.field_evidence ?? {}),
      ...(Object.keys(semantic.utility_evidence).length ? { utilities_included: semantic.utility_evidence } : {}),
      ...(semantic.deposit_rule ? { deposit_rule: semantic.deposit_rule.evidence } : {}),
      ...(semantic.parking_evidence ? { parking_info: semantic.parking_evidence } : {}),
    },
  };
}

// Union of every field any extraction path (scrape/extract/extract-photo)
// already writes to a typed column or fact_states slot. Anything a Claude
// pass returns outside this set has nowhere structured to go — see
// formatLeftoverFieldsForAdditionalInfo.
export const KNOWN_LISTING_FIELDS = [
  'address', 'lat', 'lng', 'rent', 'rent_is_estimate', 'rent_min', 'rent_max', 'floor_plans',
  'sqft', 'beds', 'baths', 'property_type', 'pet_policy', 'parking_info', 'utilities_included',
  'deposit_amount', 'deposit_rule', 'broker_fee', 'application_fee', 'application_fee_basis',
  'other_movein_fees', 'lease_term_months', 'required_fees_status', 'available_date',
  'listing_updated_at', 'photo_reliability', 'extraction_evidence', 'image_urls', 'amenities',
  'commute_minutes',
  ...LISTING_EXTRACTABLE_FACT_KEYS,
];

// Anthropic reply "envelope" keys that are metadata, not extracted facts.
export const EXTRACTION_META_KEYS = ['field_evidence', 'missing_fields', '__extractionFailed', '__extractionSkipped'];

// Fields that lost their manual override box in PropertyEditor. Their
// structured columns/fact_states are still populated normally by the
// reconcile step above — this only controls whether we *also* mirror the
// value into additional_info so it's not invisible to a user who can no
// longer see/edit a dedicated input for it.
const SURFACE_EVEN_WHEN_MAPPED_FIELDS = ['broker_fee', 'application_fee', 'commute_minutes'];

function formatKnownFieldLine(field, value) {
  switch (field) {
    case 'broker_fee':
      return `Broker fee: $${Number(value).toLocaleString()}`;
    case 'application_fee':
      return `Application fee: $${Number(value).toLocaleString()}`;
    case 'commute_minutes':
      return `Commute mentioned in listing: ${value} min each way`;
    case 'utilities_included': {
      if (!value || typeof value !== 'object' || Object.keys(value).length === 0) return null;
      const included = Object.entries(value).filter(([, v]) => v === true).map(([k]) => k.replace(/_/g, ' '));
      const tenantPaid = Object.entries(value).filter(([, v]) => v === false).map(([k]) => k.replace(/_/g, ' '));
      const parts = [];
      if (included.length) parts.push(`${included.join(', ')} included`);
      if (tenantPaid.length) parts.push(`${tenantPaid.join(', ')} tenant-paid`);
      return parts.length ? `Utilities: ${parts.join('; ')}` : null;
    }
    default:
      return null;
  }
}

function formatUnknownFieldLine(field, value) {
  const label = field.replace(/_/g, ' ');
  const shown = typeof value === 'object' ? JSON.stringify(value) : String(value);
  return `${label}: ${shown}`;
}

// Turns (a) the subset of `resolved` that used to have a manual box, and
// (b) any prose-extracted keys that don't map to a known field at all, into
// readable lines for additional_info. Nothing here is dropped silently —
// this IS the fallback net.
export function formatLeftoverFieldsForAdditionalInfo({ resolved = {}, proseRaw = {} }) {
  const lines = [];

  for (const field of SURFACE_EVEN_WHEN_MAPPED_FIELDS) {
    const value = resolved[field];
    if (value === null || value === undefined || value === '') continue;
    const line = formatKnownFieldLine(field, value);
    if (line) lines.push(line);
  }

  for (const [field, value] of Object.entries(proseRaw)) {
    if (EXTRACTION_META_KEYS.includes(field)) continue;
    if (KNOWN_LISTING_FIELDS.includes(field)) continue; // already handled elsewhere / has its own column
    if (value === null || value === undefined || value === '') continue;
    lines.push(formatUnknownFieldLine(field, value));
  }

  return lines;
}

// Auto-detected lines live under this marker, fully regenerated on every
// scrape/extract pass. Anything above the marker is the user's own text and
// is never touched — this is what satisfies "don't clobber the user's
// edits" and "don't duplicate lines already present": we don't diff against
// previous auto-lines at all, we just replace the whole auto section, which
// can never contain an internal duplicate and never bleeds into the user's
// own notes above it.
export const ADDITIONAL_INFO_AUTO_MARKER = '--- From the listing (auto-detected) ---';

export function mergeAdditionalInfo(existingText, newLines) {
  const existing = existingText ?? '';
  const markerIndex = existing.indexOf(ADDITIONAL_INFO_AUTO_MARKER);
  const userPart = (markerIndex === -1 ? existing : existing.slice(0, markerIndex)).trim();

  if (!newLines.length) {
    // Nothing new detected this pass (e.g. a re-scrape that found nothing
    // extra) — leave whatever's there (user text + any prior auto section)
    // completely alone instead of collapsing it.
    return existingText ?? null;
  }

  const deduped = [...new Set(newLines.map((l) => l.trim()).filter(Boolean))];
  const autoBlock = `${ADDITIONAL_INFO_AUTO_MARKER}\n${deduped.map((l) => `- ${l}`).join('\n')}`;
  return userPart ? `${userPart}\n\n${autoBlock}` : autoBlock;
}

// Column types from supabase/migrations (0001, 0005, 0009, 0012). Claude's
// replies aren't type-checked, and a single "$2,500" or "Now" headed for a
// numeric/date column used to make Postgres reject the whole update — losing
// every other field the scrape found along with it.
const NUMERIC_LISTING_FIELDS = [
  'lat', 'lng', 'rent', 'rent_min', 'rent_max', 'sqft', 'beds', 'baths',
  'deposit_amount', 'broker_fee', 'application_fee',
];
const INTEGER_LISTING_FIELDS = ['lease_term_months'];
const FEE_LISTING_FIELDS = ['broker_fee', 'application_fee'];
const DATE_LISTING_FIELDS = ['available_date'];
const DATETIME_LISTING_FIELDS = ['listing_updated_at'];
const BOOLEAN_LISTING_FIELDS = ['rent_is_estimate'];
const OBJECT_LISTING_FIELDS = ['utilities_included', 'other_movein_fees', 'deposit_rule', 'extraction_evidence', 'amenities'];
const ARRAY_LISTING_FIELDS = ['image_urls', 'floor_plans'];
const TEXT_LISTING_FIELDS = [
  'address', 'property_type', 'pet_policy', 'parking_info', 'required_fees_status',
  'application_fee_basis', 'photo_reliability',
];

function toListingNumber(value, field) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (FEE_LISTING_FIELDS.includes(field) && /^(?:none|free|no(?:\s+\w+)?\s+fee|\$?\s*0(?:\.0+)?)$/i.test(trimmed)) return 0;
  const cleaned = trimmed
    .replace(/[$,\s]/g, '')
    .replace(/\/(?:mo|month)$/i, '');
  return /^-?\d+(?:\.\d+)?$/.test(cleaned) ? Number(cleaned) : undefined;
}

function toListingDate(value) {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return Number.isNaN(new Date(`${trimmed}T00:00:00Z`).getTime()) ? undefined : trimmed;
  }
  // Only accept free-form dates that carry a year — "Now", "Immediately",
  // "Aug 1" are ambiguous and get kept as a note instead.
  if (!/\b\d{4}\b/.test(trimmed)) return undefined;
  const parsed = new Date(`${trimmed.replace(',', '')} UTC`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString().slice(0, 10);
}

function toListingDateTime(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function toListingBoolean(value) {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function coerceListingField(field, value) {
  if (NUMERIC_LISTING_FIELDS.includes(field)) return toListingNumber(value, field);
  if (INTEGER_LISTING_FIELDS.includes(field)) {
    const n = toListingNumber(value, field);
    return n === undefined ? undefined : Math.round(n);
  }
  if (DATE_LISTING_FIELDS.includes(field)) return toListingDate(value);
  if (DATETIME_LISTING_FIELDS.includes(field)) return toListingDateTime(value);
  if (BOOLEAN_LISTING_FIELDS.includes(field)) return toListingBoolean(value);
  if (OBJECT_LISTING_FIELDS.includes(field)) return isPlainObject(value) ? value : undefined;
  if (ARRAY_LISTING_FIELDS.includes(field)) return Array.isArray(value) ? value : undefined;
  if (TEXT_LISTING_FIELDS.includes(field)) {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return undefined;
  }
  return value;
}

// Coerces every known listing column in `fields` to the type its column
// expects ("$2,500" -> 2500, "No fee" -> 0 for fees, "2026-08-31" kept).
// Values that can't be coerced are removed and returned in `rejected` as
// readable lines, so the caller can drop them into additional_info instead
// of losing them. Null/undefined pass through untouched; unknown keys too.
export function sanitizeListingFields(fields = {}) {
  const values = { ...fields };
  const rejected = [];
  for (const [field, value] of Object.entries(fields)) {
    if (value === null || value === undefined) continue;
    const coerced = coerceListingField(field, value);
    if (coerced === undefined) {
      delete values[field];
      const shown = typeof value === 'object' ? JSON.stringify(value) : String(value);
      rejected.push(`${field.replace(/_/g, ' ')} (as stated in listing): ${shown}`);
    } else {
      values[field] = coerced;
    }
  }
  return { values, rejected };
}

export function missingListingFields(fieldNames, listing) {
  return fieldNames.filter((field) => {
    if (['extraction_evidence', 'listing_updated_at'].includes(field)) return false;
    if (field === 'deposit_rule' && listing.deposit_amount != null) return false;
    if (field === 'application_fee_basis' && listing.application_fee == null) return false;
    if (field === 'utilities_included') {
      return !listing.utilities_included || Object.keys(listing.utilities_included).length === 0;
    }
    return listing[field] == null || listing[field] === '';
  });
}

export const OPTIONAL_LISTING_SEMANTIC_FIELDS = [
  'required_fees_status',
  'deposit_rule',
  'application_fee_basis',
  'available_date',
  'listing_updated_at',
  'photo_reliability',
  'extraction_evidence',
  'scraped_at',
  'additional_info',
];

export function referencesMissingOptionalColumn(error) {
  if (!['42703', 'PGRST204'].includes(error?.code)) return false;
  return OPTIONAL_LISTING_SEMANTIC_FIELDS.some((field) => error.message?.includes(field));
}

export function stripUnsupportedOptionalListingFields(updates = {}) {
  const safe = { ...updates };
  for (const field of OPTIONAL_LISTING_SEMANTIC_FIELDS) {
    delete safe[field];
  }
  return safe;
}

// ---------------------------------------------------------------------------
// Open-ended extras. The typed fields above drive comparison; anything else a
// listing says (dishwasher, doorman, owner pays heat...) is kept as a short
// labeled item with one of a fixed set of categories, so it stays groupable
// even though the labels are free-form.
// ---------------------------------------------------------------------------

export const OTHER_DETAIL_CATEGORIES = [
  'utilities', 'building', 'unit_features', 'policies', 'fees', 'location', 'other',
];

const MAX_OTHER_DETAILS = 25;

export function normalizeOtherDetails(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const items = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 60) : '';
    const detail = typeof raw.value === 'string' || typeof raw.value === 'number'
      ? String(raw.value).trim().slice(0, 200)
      : '';
    if (!label || !detail) continue;
    const category = OTHER_DETAIL_CATEGORIES.includes(raw.category) ? raw.category : 'other';
    const key = `${label.toLowerCase()}|${detail.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ label, value: detail, category });
    if (items.length >= MAX_OTHER_DETAILS) break;
  }
  return items;
}

// fact_states entries implied by an extraction reply: laundry, AC, and the
// open-ended other_details list. Same shapes the editor and scrape path write.
export function factStatesFromExtraction(extracted = {}) {
  const facts = {};
  if (['in_unit', 'shared', 'none'].includes(extracted.laundry)) {
    facts.laundry = extracted.laundry === 'none'
      ? { status: 'confirmed_absent', value: 'none', source: 'listing' }
      : { status: 'confirmed_present', value: extracted.laundry, source: 'listing' };
  }
  const ac = typeof extracted.air_conditioning === 'boolean' ? extracted.air_conditioning : extracted.central_ac;
  if (typeof ac === 'boolean') {
    facts.air_conditioning = {
      status: ac ? 'confirmed_present' : 'confirmed_absent',
      value: ac,
      source: 'listing',
    };
  }
  // Backstop for the prompt: drop extras that restate something with its own
  // field (lease term, pets...) or that repeat utilities already captured in
  // utilities_included, so the same fact never shows up twice.
  const hasUtilities = extracted.utilities_included
    && typeof extracted.utilities_included === 'object'
    && Object.keys(extracted.utilities_included).length > 0;
  const otherDetails = normalizeOtherDetails(extracted.other_details).filter((item) => {
    if (TYPED_FIELD_LABEL.test(item.label)) return false;
    if (NOT_A_FACT_LABEL.test(item.label)) return false;
    if (hasUtilities && item.category === 'utilities') return false;
    return true;
  });
  if (otherDetails.length > 0) facts.other_details = otherDetails;
  return facts;
}

// Scores and marketing blurbs the prompt asks the model to skip; dropped here too.
const NOT_A_FACT_LABEL = /^(walk|bike|transit)\s*score|^(description|overview|location|what'?s special|highlights?|summary)$/i;

// Labels of facts that already have their own field.
const TYPED_FIELD_LABEL = /^(lease( term| length)?|pets?( policy)?|parking|laundry|a\/?c|air[ -]?conditioning|(security )?deposit|rent|price|beds?|bedrooms?|baths?|bathrooms?|sq\.? ?ft|square (feet|footage)|size|address|property (type|subtype)|home type)$/i;

// Small clean-ups applied to a model reply before it's saved: consistent
// sentence-case on free-text fields and "available now" -> today's date.
export function tidyExtractedListing(extracted) {
  if (!extracted || typeof extracted !== 'object') return extracted;
  for (const field of ['pet_policy', 'parking_info', 'property_type']) {
    if (typeof extracted[field] === 'string') extracted[field] = capitalizeFirst(extracted[field]);
  }
  if (extracted.available_date !== undefined) {
    extracted.available_date = normalizeAvailableNow(extracted.available_date);
  }
  return extracted;
}

export function capitalizeFirst(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed ? trimmed[0].toUpperCase() + trimmed.slice(1) : trimmed;
}

// "available now" / "immediately" is not a date; turn it into today's date so
// it lands in the available-date field instead of being rejected into Notes.
export function normalizeAvailableNow(value, today = new Date()) {
  if (typeof value === 'string' && /\b(now|immediate(ly)?|asap|today)\b/i.test(value)
    && !/\d/.test(value)) {
    return today.toISOString().slice(0, 10);
  }
  return value;
}

// ---------------------------------------------------------------------------
// Isolating the main listing inside a whole-page paste. The model returns the
// first and last few words of the listing section (cheap) instead of copying
// the whole section back (slow, and it crowds out real extraction).
// ---------------------------------------------------------------------------

function looseMatcher(phrase) {
  const words = String(phrase ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return null;
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(escaped.join('\\s+'), 'i');
}

// Returns the text from `start` through `end` (whitespace-tolerant), or null if
// either marker can't be found in order — callers fall back to the whole paste.
export function sliceBetweenMarkers(text, start, end) {
  const source = String(text ?? '');
  const startRe = looseMatcher(start);
  const endRe = looseMatcher(end);
  if (!startRe || !endRe) return null;
  const startMatch = startRe.exec(source);
  if (!startMatch) return null;
  const rest = source.slice(startMatch.index);
  const endMatch = endRe.exec(rest);
  if (!endMatch) return null;
  const slice = rest.slice(0, endMatch.index + endMatch[0].length);
  return slice.length >= 80 ? slice : null;
}

// Lease length stated outright ("Lease term: 1 Year", "12-month lease"). A code
// backstop for the model so this field never depends on it noticing a small
// facts-and-features line.
export function leaseTermFromText(text) {
  const source = String(text ?? '');
  const labeled = source.match(/lease\s*(?:term|length)s?\s*:?\s*(\d{1,2})\s*(year|yr|month|mo)/i);
  const phrased = source.match(/\b(\d{1,2})[\s-]*(year|yr|month|mo)s?[\s-]*lease\b/i);
  const match = labeled ?? phrased;
  if (!match) return null;
  const n = Number(match[1]);
  const months = /^y/i.test(match[2]) ? n * 12 : n;
  return months >= 1 && months <= 60 ? months : null;
}

// A fee the rental site itself charges to apply through it ("Just $40 for 30
// days" on Zillow applications) is not the landlord's application fee. The
// prompt says so, but the model doesn't always listen, so check the text too.
export function isPlatformApplicationFee(fee, text) {
  const n = Number(fee);
  if (!Number.isFinite(n)) return false;
  return new RegExp(String.raw`just\s*\$\s*${n}(?:\.00)?\s*for\s*\d+\s*days`, 'i').test(String(text ?? ''));
}
