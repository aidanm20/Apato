// Maps maxcopell/zillow-detail-scraper's output onto comparison_properties
// columns. The actor returns two very different shapes depending on the URL
// you feed it:
//  - a "homedetails" URL (a single house/condo/unit) → top-level price,
//    bedrooms, bathrooms, resoFacts, etc.
//  - an "apartments" community URL (a building with many units) → no
//    top-level price/bedrooms/bathrooms at all; instead a `floorPlans` array
//    (one entry per unit type) plus `detailedPetPolicy`/`amenityDetails`.
// Both shapes verified against real scrapes. The caller always keeps the
// untouched raw object in `raw_extracted` so nothing is lost if a path here
// turns out wrong for some listing type we haven't seen yet.

function firstDefined(...values) {
  for (const v of values) {
    if (v !== undefined && v !== null) return v;
  }
  return null;
}

function extractAddress(raw) {
  if (typeof raw.fullAddress === 'string') return raw.fullAddress;
  if (typeof raw.address === 'string') return raw.address;
  const a = raw.address;
  if (a && typeof a === 'object') {
    return [a.streetAddress, a.city, a.state, a.zipcode].filter(Boolean).join(', ');
  }
  return raw.streetAddress ?? null;
}

// Representative floor plan for a community listing — the cheapest unit
// type, since that's the one most comparable to a single asking rent.
function cheapestFloorPlan(raw) {
  if (!Array.isArray(raw.floorPlans) || raw.floorPlans.length === 0) return null;
  return raw.floorPlans.reduce((min, fp) => {
    const price = fp.minPrice ?? fp.maxPrice;
    const minPrice = min?.minPrice ?? min?.maxPrice;
    return price != null && (minPrice == null || price < minPrice) ? fp : min;
  }, raw.floorPlans[0]);
}

function extractRent(raw) {
  // homeStatus is only present on single-unit "homedetails" listings. If the
  // listing is for sale (not for rent), `price` is a sale price, not a rent —
  // never surface it as one, even though the field name is the same.
  if (raw.homeStatus === 'FOR_SALE' || raw.homeStatus === 'SOLD') return null;

  // A real Zillow rent is never $0 — 0 here means the actor found no live
  // price (often an inactive/removed listing), not that rent is free.
  const direct = firstDefined(raw.price, raw.listingPrice?.amount);
  if (direct != null && direct > 0) return Number(direct);

  const plan = cheapestFloorPlan(raw);
  const planPrice = plan?.minPrice ?? plan?.maxPrice;
  return planPrice != null && planPrice > 0 ? Number(planPrice) : null;
}

function extractImages(raw) {
  const photoObjs = raw.responsivePhotos ?? raw.originalPhotos ?? raw.photos;
  if (Array.isArray(photoObjs) && photoObjs.length > 0) {
    const urls = photoObjs
      .map((p) => p.url ?? p.mixedSources?.jpeg?.at(-1)?.url)
      .filter(Boolean);
    if (urls.length > 0) return urls;
  }
  if (Array.isArray(raw.galleryPhotos) && raw.galleryPhotos.length > 0) {
    return raw.galleryPhotos.map((p) => p.url).filter(Boolean);
  }
  return raw.desktopWebHdpImageLink ? [raw.desktopWebHdpImageLink] : [];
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
  return null; // community listings don't expose structured parking data — leave for the description pass
}

function extractPetPolicy(raw) {
  // Community listings: detailedPetPolicy.petPolicies is the richest source.
  if (Array.isArray(raw.detailedPetPolicy?.petPolicies) && raw.detailedPetPolicy.petPolicies.length > 0) {
    const allowed = raw.detailedPetPolicy.petPolicies
      .filter((p) => p.allowed)
      .map((p) => (p.petSize ? `${p.petSize} ${p.petType}` : p.petType));
    if (allowed.length > 0) return `Allowed: ${allowed.join(', ')}`;
  }
  if (Array.isArray(raw.amenityDetails?.pets) && raw.amenityDetails.pets.length > 0) {
    return `Allowed: ${raw.amenityDetails.pets.join(', ')}`;
  }

  // Single-unit listings: resoFacts.allowedPets (array) on some listings,
  // otherwise just a hasPetsAllowed boolean with no type breakdown.
  const allowedList = raw.resoFacts?.allowedPets;
  if (Array.isArray(allowedList) && allowedList.length > 0) {
    return `Allowed: ${allowedList.join(', ')}`;
  }
  if (raw.resoFacts?.hasPetsAllowed === true) return 'Allowed (details not specified)';
  if (raw.resoFacts?.hasPetsAllowed === false) return 'Not allowed';

  return null; // don't assume "no pets" from missing data — stay unconfirmed instead
}

function extractPropertyType(raw) {
  const direct = firstDefined(raw.homeType, raw.resoFacts?.homeType);
  if (direct) return direct;
  // buildingType on community listings is a status flag ("FOR_RENT"), not a
  // home type — floorPlans presence is what actually signals "apartment".
  if (Array.isArray(raw.floorPlans) && raw.floorPlans.length > 0) return 'Apartment';
  return null;
}

function extractDescription(raw) {
  return firstDefined(raw.description, raw.homeDescription, raw.remarks);
}

export function normalizeZillowDetail(raw) {
  const plan = cheapestFloorPlan(raw);
  return {
    address: extractAddress(raw),
    lat: firstDefined(raw.latitude, raw.coordinates?.latitude) ?? null,
    lng: firstDefined(raw.longitude, raw.coordinates?.longitude) ?? null,
    rent: extractRent(raw),
    rent_is_estimate: false,
    sqft: firstDefined(raw.livingArea, raw.livingAreaValue, plan?.sqft) ?? null,
    beds: firstDefined(raw.bedrooms, raw.resoFacts?.bedrooms, plan?.beds) ?? null,
    baths: firstDefined(raw.bathrooms, raw.resoFacts?.bathrooms, plan?.baths) ?? null,
    property_type: extractPropertyType(raw),
    pet_policy: extractPetPolicy(raw),
    parking_info: extractParkingInfo(raw),
    utilities_included: null, // not present in resoFacts on the samples checked — leave for description pass
    deposit_amount: null,
    broker_fee: null,
    application_fee: null,
    other_movein_fees: null,
    lease_term_months: null, // Zillow's leaseTerm is free text ("Flexible Lease" etc), not a number
    image_urls: extractImages(raw),
    description: extractDescription(raw),
  };
}
