import { LISTING_EXTRACTABLE_FACT_KEYS } from './requirementVerification';

const UTILITY_ALIASES = {
  heat: /\bheat(?:ing)?\b/i,
  hot_water: /\bhot\s*water\b/i,
  electricity: /\belectric(?:ity)?\b/i,
  gas: /\bgas\b/i,
  water: /\bwater\b/i,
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
  const proseParking = prose.parking_info;
  const semanticParking = semantic.parking_info;
  const parkingInfo = semanticParking
    ?? (proseParking && (isWeakParking(mapped.parking_info) || String(proseParking).length > String(mapped.parking_info ?? '').length)
      ? proseParking
      : mapped.parking_info);
  const depositRule = semantic.deposit_rule ?? prose.deposit_rule ?? mapped.deposit_rule ?? null;
  const depositAmount = semantic.deposit_amount
    ?? (depositRule?.type === 'months_of_rent' && Number.isFinite(Number(mapped.rent ?? prose.rent))
      ? Number(mapped.rent ?? prose.rent) * Number(depositRule.multiplier)
      : prose.deposit_amount ?? mapped.deposit_amount ?? null);
  const estimateLanguage = /\b(?:starting at|from)\s*\$|\$\s*[\d,]+(?:\.\d+)?\s*(?:-|to)\s*\$|\$\s*[\d,]+(?:\.\d+)?\s*\+/i.test(text);
  const fixedMonthlyPrice = /\$\s*[\d,]+(?:\.\d+)?\s*\/\s*(?:mo|month)\b/i.test(text);
  const rentIsEstimate = estimateLanguage
    ? true
    : fixedMonthlyPrice
      ? false
      : prose.rent_is_estimate ?? mapped.rent_is_estimate ?? false;

  return {
    ...mapped,
    // Also drop empty strings, not just null/undefined — a Claude reply that
    // returns e.g. pet_policy: "" (present-but-empty, not actually stated)
    // would otherwise silently blank out a good structured `mapped` value.
    ...Object.fromEntries(Object.entries(prose).filter(([, value]) => value !== undefined && value !== null && value !== '')),
    parking_info: parkingInfo ?? null,
    utilities_included: utilityValue,
    deposit_rule: depositRule,
    deposit_amount: depositAmount,
    rent_is_estimate: rentIsEstimate,
    required_fees_status: semantic.required_fees_status ?? prose.required_fees_status ?? mapped.required_fees_status ?? null,
    application_fee_basis: semantic.application_fee_basis ?? prose.application_fee_basis ?? mapped.application_fee_basis ?? null,
    application_fee: semantic.application_fee ?? prose.application_fee ?? mapped.application_fee ?? null,
    available_date: semantic.available_date ?? prose.available_date ?? mapped.available_date ?? null,
    listing_updated_at: semantic.listing_updated_at ?? prose.listing_updated_at ?? mapped.listing_updated_at ?? null,
    photo_reliability: semantic.photo_reliability ?? prose.photo_reliability ?? mapped.photo_reliability ?? null,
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
export const EXTRACTION_META_KEYS = ['field_evidence', 'missing_fields', '__extractionFailed'];

// Fields that lost their manual override box in PropertyEditor. Their
// structured columns/fact_states are still populated normally by the
// reconcile step above — this only controls whether we *also* mirror the
// value into additional_info so it's not invisible to a user who can no
// longer see/edit a dedicated input for it.
const SURFACE_EVEN_WHEN_MAPPED_FIELDS = ['broker_fee', 'application_fee', 'utilities_included', 'commute_minutes'];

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
