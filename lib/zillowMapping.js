// Maps maxcopell/zillow-detail-scraper's output onto comparison_properties
// columns. Verified against one real run (an inactive/removed listing) —
// field paths below are confirmed correct for that shape, but rent/pricing
// specifics on an ACTIVE listing haven't been checked yet, so treat rent
// extraction as still worth double-checking on a live listing. The caller
// always keeps the untouched raw object in `raw_extracted` so nothing is
// lost if a path here turns out wrong for some listing types.

function firstDefined(...values) {
  for (const v of values) {
    if (v !== undefined && v !== null) return v;
  }
  return null;
}

function extractAddress(raw) {
  if (typeof raw.address === 'string') return raw.address;
  const a = raw.address;
  if (a && typeof a === 'object') {
    return [a.streetAddress, a.city, a.state, a.zipcode].filter(Boolean).join(', ');
  }
  return raw.streetAddress ?? null;
}

function extractRent(raw) {
  // A real Zillow rent is never $0 — 0 here means the actor found no live
  // price (often an inactive/removed listing), not that rent is free.
  const value = firstDefined(raw.price, raw.listingPrice?.amount);
  return value != null && value > 0 ? Number(value) : null;
}

function extractImages(raw) {
  const photos = raw.responsivePhotos ?? raw.originalPhotos;
  if (!Array.isArray(photos)) return raw.desktopWebHdpImageLink ? [raw.desktopWebHdpImageLink] : [];
  return photos
    .map((p) => p.url ?? p.mixedSources?.jpeg?.at(-1)?.url)
    .filter(Boolean);
}

function extractParkingInfo(raw) {
  const facts = raw.resoFacts ?? {};
  if (Array.isArray(facts.parkingFeatures) && facts.parkingFeatures.length > 0) {
    return facts.parkingFeatures.join(', ');
  }
  if (facts.hasAttachedGarage) return 'Attached garage';
  if (facts.hasGarage) return 'Garage';
  if (facts.hasCarport) return 'Carport';
  if (facts.parkingCapacity > 0) return `${facts.parkingCapacity} space(s)`;
  if (Array.isArray(facts.otherParking) && facts.otherParking.length > 0) {
    return facts.otherParking.join(', '); // e.g. "Contact manager" — honestly unresolved, not "no parking"
  }
  return null;
}

function extractPetPolicy(raw) {
  const allowed = raw.resoFacts?.allowedPets;
  if (Array.isArray(allowed) && allowed.length > 0) {
    return `Allowed: ${allowed.join(', ')}`;
  }
  return null; // don't assume "no pets" from an empty/missing list — stay unconfirmed instead
}

function extractDescription(raw) {
  return firstDefined(raw.description, raw.homeDescription, raw.remarks);
}

export function normalizeZillowDetail(raw) {
  return {
    address: extractAddress(raw),
    lat: firstDefined(raw.latitude, raw.coordinates?.latitude) ?? null,
    lng: firstDefined(raw.longitude, raw.coordinates?.longitude) ?? null,
    rent: extractRent(raw),
    rent_is_estimate: false,
    sqft: firstDefined(raw.livingArea, raw.livingAreaValue) ?? null,
    beds: firstDefined(raw.bedrooms, raw.resoFacts?.bedrooms) ?? null,
    baths: firstDefined(raw.bathrooms, raw.resoFacts?.bathrooms) ?? null,
    property_type: firstDefined(raw.homeType, raw.resoFacts?.homeType) ?? null,
    pet_policy: extractPetPolicy(raw),
    parking_info: extractParkingInfo(raw),
    utilities_included: null, // not present in resoFacts on the sample checked — leave for description pass
    deposit_amount: null,
    broker_fee: null,
    application_fee: null,
    other_movein_fees: null,
    lease_term_months: null, // Zillow's leaseTerm is free text ("Contact For Details" etc), not a number
    image_urls: extractImages(raw),
    description: extractDescription(raw),
  };
}
