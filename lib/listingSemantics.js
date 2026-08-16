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
    ...Object.fromEntries(Object.entries(prose).filter(([, value]) => value !== undefined && value !== null)),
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
