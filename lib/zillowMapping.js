import { categorizeAmenities, deriveAmenityFacts } from '@/lib/amenityTaxonomy';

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

// The actor fills enum lists it has no data for with "Unknown" (and uses
// "other" as a catch-all) — neither says anything about the listing.
const PLACEHOLDER_LABEL = /^(?:unknown|other)$/i;

// By Oct 2026 the actor had renamed its output fields (address -> listingAddress,
// floorPlans -> listingFloorPlans with bedrooms/bathrooms/livingArea,
// photos -> listingPhotos, detailedPetPolicy moved under buildingAttributes).
// Nothing below recognised the new names, so scrapes mapped to almost all
// nulls. Rather than fork every extractor, translate the new shape onto the
// legacy names here; legacy fields win when both exist.
function adaptActorShape(raw) {
  const building = raw.buildingAttributes ?? {};
  const listingPlans = Array.isArray(raw.listingFloorPlans) ? raw.listingFloorPlans : null;
  return {
    ...raw,
    address: raw.address ?? raw.listingAddress?.full ?? null,
    price: raw.price ?? raw.listingPrice?.amount ?? raw.listingPrice?.value ?? null,
    floorPlans: raw.floorPlans ?? listingPlans?.map((fp) => ({
      ...fp,
      beds: fp.beds ?? fp.bedrooms ?? null,
      baths: fp.baths ?? fp.bathrooms ?? null,
      sqft: fp.sqft ?? fp.livingArea ?? null,
    })) ?? null,
    responsivePhotos: raw.responsivePhotos ?? raw.listingPhotos ?? null,
    desktopWebHdpImageLink: raw.desktopWebHdpImageLink ?? raw.mainImage?.hiRes ?? null,
    detailedPetPolicy: raw.detailedPetPolicy ?? building.detailedPetPolicy ?? null,
  };
}

// Zillow community URLs can point at one specific unit with a "#udp-<zpid>"
// fragment. When that unit is in the floor plans, its own price/size is the
// listing the user meant — not the cheapest plan in the building.
function selectedUnit(raw) {
  const url = String(raw.addressOrUrlFromInput ?? raw.propertyUrl ?? '');
  const zpid = url.match(/udp-(\d+)/)?.[1];
  if (!zpid || !Array.isArray(raw.floorPlans)) return null;
  for (const plan of raw.floorPlans) {
    const unit = (plan.units ?? []).find((u) => String(u.zpid) === zpid);
    if (unit) return { plan, unit };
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

function normalizedDate(value, dateOnly = false) {
  if (value == null || value === '') return null;
  const numeric = typeof value === 'number'
    ? new Date(value < 1e12 ? value * 1000 : value)
    : new Date(value);
  if (Number.isNaN(numeric.getTime())) return null;
  return dateOnly ? numeric.toISOString().slice(0, 10) : numeric.toISOString();
}

function hasDirectRent(raw) {
  const value = firstDefined(raw.price, raw.listingPrice?.amount);
  return value != null && Number(value) > 0;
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

// Zillow's structured enum values are PascalCase tokens ("ParkingLot",
// "WasherDryerHookups") — not meant for display as-is.
function humanizeEnum(token) {
  return String(token).replace(/([a-z])([A-Z])/g, '$1 $2');
}

// Most listings give parking entries as plain enum-token strings, but some
// community listings structure each entry as an object instead — e.g.
// { type: 'Garage', fee: 50 } — so stringifying naively with humanizeEnum
// (String(obj) -> "[object Object]") silently produces garbage. Pull a
// readable label (+ fee, if present) out of either shape, or drop the entry.
function describeParkingEntry(entry) {
  if (typeof entry === 'string' && entry.trim()) return PLACEHOLDER_LABEL.test(entry.trim()) ? null : humanizeEnum(entry);
  if (entry && typeof entry === 'object') {
    const label = entry.type ?? entry.name ?? entry.label ?? entry.policy ?? entry.parkingType;
    if (typeof label !== 'string' || !label.trim() || PLACEHOLDER_LABEL.test(label.trim())) return null;
    const humanLabel = humanizeEnum(label);
    const fee = entry.fee ?? entry.price ?? entry.cost;
    return Number.isFinite(Number(fee)) && Number(fee) > 0 ? `${humanLabel} ($${fee}/mo)` : humanLabel;
  }
  return null;
}

function joinParkingEntries(list) {
  return list.map(describeParkingEntry).filter(Boolean).join(', ');
}

function extractParkingInfo(raw) {
  const facts = raw.resoFacts ?? {};
  if (Array.isArray(facts.parkingFeatures) && facts.parkingFeatures.length > 0) {
    const joined = joinParkingEntries(facts.parkingFeatures);
    if (joined) return joined;
  }
  if (facts.hasAttachedGarage) return 'Attached garage';
  if (facts.hasGarage) return 'Garage';
  if (facts.hasCarport) return 'Carport';
  if (facts.parkingCapacity > 0) return `${facts.parkingCapacity} space(s)`;
  if (Array.isArray(facts.otherParking) && facts.otherParking.length > 0) {
    const joined = joinParkingEntries(facts.otherParking); // e.g. "Contact manager" — honestly unresolved, not "no parking"
    if (joined) return joined;
  }

  // Community listings ("apartments" URLs) put this under buildingAttributes
  // instead of resoFacts. parkingDescription is free text and can say more
  // than parkingTypes does — e.g. parkingTypes: ["None"] (no dedicated lot)
  // while parkingDescription still says "Private driveway or street
  // parking." Prefer it when present since it's strictly more informative.
  const building = raw.buildingAttributes ?? {};
  if (typeof building.parkingDescription === 'string' && building.parkingDescription.trim()) {
    return building.parkingDescription.trim();
  }
  if (Array.isArray(building.parkingTypes) && building.parkingTypes.length > 0) {
    const joined = joinParkingEntries(building.parkingTypes);
    if (joined) return joined;
  }
  if (Array.isArray(building.detailedParkingPolicies) && building.detailedParkingPolicies.length > 0) {
    const joined = joinParkingEntries(building.detailedParkingPolicies);
    if (joined) return joined;
  }

  // Single-unit listings sometimes only have this in the "at a glance" fact
  // list rather than any of the fields above.
  const glanceParking = atAGlanceFactValue(raw, 'Parking');
  if (glanceParking && glanceParking !== 'No Data') return glanceParking;

  // Newer actor output sometimes only mentions parking in the building's
  // free-form amenity list ("On-Site Parking", "Garage Parking").
  const amenityParking = (building.customPropertyAmenities ?? [])
    .filter((a) => typeof a === 'string' && /parking|garage/i.test(a));
  if (amenityParking.length > 0) return amenityParking.join(', ');

  return null; // truly not exposed structurally — leave for the description pass
}

// resoFacts.atAGlanceFacts is a [{ factLabel, factValue }] list Zillow shows
// as quick-glance cards on single-unit listings — factValue is often absent
// (Zillow itself has no data for that card, not a scrape miss) but when
// present it can hold info ("Deposit & fees", "One-time fees", "Laundry",
// "Parking") that isn't structured anywhere else in the actor's output.
function atAGlanceFacts(raw) {
  const facts = raw.resoFacts?.atAGlanceFacts ?? raw.atAGlanceFacts;
  return Array.isArray(facts) ? facts : [];
}

function atAGlanceFactValue(raw, label) {
  const fact = atAGlanceFacts(raw).find((f) => f.factLabel === label);
  return typeof fact?.factValue === 'string' && fact.factValue.trim() ? fact.factValue.trim() : null;
}

// Free-text "label: value" lines worth handing to the description-based
// Claude extraction pass as extra context — these facts don't follow a
// fixed format (a deposit could be a flat number, a range, "1 month's
// rent", etc.), so parsing them here with regex would be brittle. Letting
// Claude read the labeled text is more robust to that variation.
export function extractLabeledFactsText(raw) {
  return atAGlanceFacts(raw)
    .filter((f) => typeof f.factValue === 'string' && f.factValue.trim())
    .map((f) => `${f.factLabel}: ${f.factValue.trim()}`);
}

// Same shape PropertyEditor.jsx's manual form already writes: 'in_unit' | 'shared' | 'none'.
function extractLaundry(raw) {
  const building = raw.buildingAttributes ?? {};
  const appliances = Array.isArray(building.appliances) ? building.appliances : [];
  // amenitySummary.laundry entries are themselves already a verdict
  // ("Shared laundry", "Washer/dryer", "In unit") — check them directly
  // rather than just scanning for appliance keywords, since "shared" won't
  // match a washer/dryer regex at all.
  const laundrySummary = Array.isArray(raw.amenitySummary?.laundry) ? raw.amenitySummary.laundry : [];

  if (laundrySummary.some((s) => /shared/i.test(String(s)))) {
    return { status: 'confirmed_present', value: 'shared', source: 'listing' };
  }
  // Zillow's `appliances` array on community listings is unreliable for
  // proving *absence* of laundry (seen listings with a washer/dryer stated
  // in the description that don't list it here at all) — only trust it as
  // a positive signal, never infer "none" from it being missing.
  // Hookups ("WasherDryerHookups") mean there's a connection but no machine —
  // not in-unit laundry — so those entries are skipped rather than matched.
  const mentionsWasherDryer = (list) => list.some((s) => !/hook-?up/i.test(String(s)) && /washer|dryer|in.?unit/i.test(String(s)));
  if (mentionsWasherDryer(appliances) || mentionsWasherDryer(laundrySummary)) {
    return { status: 'confirmed_present', value: 'in_unit', source: 'listing' };
  }
  if (building.hasSharedLaundry === true) return { status: 'confirmed_present', value: 'shared', source: 'listing' };
  return null; // not stated — don't guess; let the description pass try instead
}

const UTILITY_NAME_MAP = {
  heat: 'heat',
  hotwater: 'hot_water',
  electricity: 'electricity',
  gas: 'gas',
  water: 'water',
  internet: 'internet',
  wifi: 'internet',
};

// Maps Zillow's utilitiesIncluded strings (e.g. "Heat", "HotWater") onto the
// exact key set PropertyEditor.jsx's checkboxes use. Only sets keys Zillow
// actually listed — omitted keys stay unstated, not "false"/not-included.
function extractUtilitiesIncluded(raw) {
  const list = raw.buildingAttributes?.utilitiesIncluded;
  if (!Array.isArray(list) || list.length === 0) return null;
  const result = {};
  for (const item of list) {
    const key = UTILITY_NAME_MAP[String(item).toLowerCase().replace(/[^a-z]/g, '')];
    if (key) result[key] = true;
  }
  return Object.keys(result).length > 0 ? result : null;
}

// Community listings sometimes do have these structured (not just in prose)
// — e.g. depositFeeMin/Max as a range, applicationFee as a flat number.
// deposit_amount has no min/max columns like rent does, so use the low end
// of the range (same "cheapest/most favorable number" convention as rent).
function extractDepositAmount(raw) {
  const building = raw.buildingAttributes ?? {};
  return firstDefined(building.depositFeeMin, building.depositFeeMax);
}

function extractApplicationFee(raw) {
  return raw.buildingAttributes?.applicationFee ?? null;
}

// Zillow's leaseTerm/leaseLengths fields are free text ("12 month lease terms
// available", "Flexible Lease") — pull a number out when there is one instead
// of discarding the field entirely.
function extractLeaseTermMonths(raw, plan = cheapestFloorPlan(raw)) {
  const text = raw.buildingAttributes?.leaseLengths || plan?.leaseTerm || raw.resoFacts?.leaseTerm;
  if (typeof text !== 'string') return null;
  const match = text.match(/(\d+)\s*month/i);
  return match ? Number(match[1]) : null;
}

// Rent range across all floor plans (community listings can have several unit
// types under one listing link, e.g. a 1BR at $4,945 and a 2BR at $6,745).
// Single-unit listings just get rent_min === rent_max === rent.
function extractRentRange(raw, rent) {
  if (!Array.isArray(raw.floorPlans) || raw.floorPlans.length === 0) {
    return { rent_min: rent, rent_max: rent };
  }
  const prices = raw.floorPlans
    .flatMap((fp) => [fp.minPrice, fp.maxPrice])
    .filter((p) => typeof p === 'number' && p > 0);
  if (prices.length === 0) return { rent_min: rent, rent_max: rent };
  return { rent_min: Math.min(...prices), rent_max: Math.max(...prices) };
}

function extractFloorPlans(raw) {
  if (!Array.isArray(raw.floorPlans) || raw.floorPlans.length === 0) return null;
  return raw.floorPlans.map((fp) => ({
    name: fp.name ?? null,
    beds: fp.beds ?? null,
    baths: fp.baths ?? null,
    sqft: fp.sqft ?? null,
    min_price: fp.minPrice ?? null,
    max_price: fp.maxPrice ?? null,
    unit_count: Array.isArray(fp.units) ? fp.units.length : null,
  }));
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
  // Newer actor output: a plain enum list ("Cats", "SmallDogs").
  const buildingPets = (raw.buildingAttributes?.petPolicies ?? [])
    .filter((p) => typeof p === 'string' && p.trim() && !PLACEHOLDER_LABEL.test(p.trim()));
  if (buildingPets.length > 0) {
    return `Allowed: ${buildingPets.map(humanizeEnum).join(', ')}`;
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

// Flattens whatever shape the actor puts amenity/feature labels in for a
// given section into a plain string list. The actor's exact field names for
// this haven't been pinned down against a real sample the way parking/pet
// policy have (see file header) — amenityDetails is known to be an object
// keyed by category (petPolicy uses it for `.pets`, laundry uses
// amenitySummary), so the same shape is assumed here for building/community
// features; buildingAttributes and resoFacts are checked too since Zillow
// has moved fields between them before. Every path is additive (concat, not
// first-match) so nothing is lost if more than one turns out to be real.
function collectLabels(...sources) {
  const labels = [];
  for (const source of sources) {
    if (Array.isArray(source)) {
      for (const entry of source) {
        const label = typeof entry === 'string'
          ? entry
          : entry && typeof entry === 'object' ? entry.name ?? entry.label ?? entry.type ?? entry.feature : null;
        if (typeof label === 'string' && label.trim() && !PLACEHOLDER_LABEL.test(label.trim())) {
          labels.push(humanizeEnum(label.trim()));
        }
      }
    } else if (source && typeof source === 'object') {
      for (const value of Object.values(source)) {
        if (Array.isArray(value)) labels.push(...collectLabels(value));
      }
    }
  }
  return labels;
}

function extractAmenities(raw) {
  const building = raw.buildingAttributes ?? {};
  const features = raw.propertyFeatures ?? {};
  // has* flags are only trusted when true — the actor sets false whenever it
  // has no data, which isn't proof of absence.
  const flagged = (flag, label) => (building[flag] === true ? [label] : []);
  const buildingLabels = collectLabels(
    building.communityFeatures,
    building.amenities,
    raw.amenityDetails?.community,
    raw.amenitySummary?.community,
    building.communityRooms,
    building.outdoorCommonAreas,
    building.securityTypes,
    building.sportsCourts,
    building.customPropertyAmenities,
    flagged('hasSwimmingPool', 'Swimming Pool'),
    flagged('hasHotTub', 'Hot Tub'),
  );
  const airConditioning = typeof building.airConditioning === 'string' && !/^(?:unknown|none|no)$/i.test(building.airConditioning.trim())
    ? ['Air Conditioning']
    : [];
  const unitLabels = collectLabels(
    raw.resoFacts?.appliances,
    raw.resoFacts?.flooring,
    raw.resoFacts?.interiorFeatures,
    raw.amenityDetails?.unit,
    building.appliances,
    building.floorCoverings,
    features.appliances,
    features.flooring,
    features.interiorFeatures,
    features.cooling,
    airConditioning,
    flagged('hasPatioBalcony', 'Balcony'),
    flagged('hasFireplace', 'Fireplace'),
  );
  if (buildingLabels.length === 0 && unitLabels.length === 0) return null;
  const catalog = {};
  if (buildingLabels.length > 0) catalog.building = categorizeAmenities(buildingLabels, 'building');
  if (unitLabels.length > 0) catalog.unit = categorizeAmenities(unitLabels, 'unit');
  return catalog;
}

export function normalizeZillowDetail(input) {
  const raw = adaptActorShape(input);
  const selected = selectedUnit(raw);
  const plan = selected?.plan ?? cheapestFloorPlan(raw);
  const unitPrice = Number(selected?.unit?.price);
  const hasUnitPrice = Number.isFinite(unitPrice) && unitPrice > 0;
  const rent = hasUnitPrice ? unitPrice : extractRent(raw);
  const { rent_min, rent_max } = hasUnitPrice
    ? { rent_min: unitPrice, rent_max: unitPrice }
    : extractRentRange(raw, rent);
  const amenities = extractAmenities(raw);
  const amenityFacts = amenities ? deriveAmenityFacts(amenities, 'listing') : {};
  return {
    address: extractAddress(raw),
    lat: firstDefined(raw.latitude, raw.coordinates?.latitude) ?? null,
    lng: firstDefined(raw.longitude, raw.coordinates?.longitude) ?? null,
    rent,
    // A direct homedetails price (or the specific unit the URL pointed at)
    // belongs to this listing. Floor-plan ranges attached by the scraper may
    // describe the wider building and must not turn that fixed asking rent
    // into a misleading “starting at” price.
    rent_is_estimate: !hasUnitPrice && !hasDirectRent(raw) && rent_min != null && rent_max != null && rent_min !== rent_max,
    rent_min,
    rent_max,
    floor_plans: extractFloorPlans(raw),
    sqft: firstDefined(raw.livingArea, raw.livingAreaValue, selected?.unit?.livingArea, plan?.sqft) ?? null,
    beds: firstDefined(raw.bedrooms, raw.resoFacts?.bedrooms, plan?.beds) ?? null,
    baths: firstDefined(raw.bathrooms, raw.resoFacts?.bathrooms, plan?.baths) ?? null,
    property_type: extractPropertyType(raw),
    pet_policy: extractPetPolicy(raw),
    parking_info: extractParkingInfo(raw),
    utilities_included: extractUtilitiesIncluded(raw),
    deposit_amount: extractDepositAmount(raw),
    broker_fee: null, // not present structurally on any sample checked so far — description pass only
    application_fee: extractApplicationFee(raw),
    other_movein_fees: null,
    lease_term_months: extractLeaseTermMonths(raw, plan),
    required_fees_status: null,
    deposit_rule: null,
    application_fee_basis: null,
    available_date: normalizedDate(firstDefined(
      raw.availableDate,
      raw.moveInDate,
      raw.resoFacts?.availabilityDate,
      raw.buildingAttributes?.availableDate,
      plan?.availableFrom,
    ), true),
    listing_updated_at: normalizedDate(firstDefined(raw.lastUpdated, raw.listingUpdatedAt, raw.attributionInfo?.lastUpdated)),
    photo_reliability: null,
    extraction_evidence: {},
    image_urls: extractImages(raw),
    description: extractDescription(raw),
    laundry: extractLaundry(raw),
    amenities: amenities ?? {},
    // Tier-1 scorable facts derived from the amenities catalog (pool,
    // hot_tub, air conditioning, etc.) — same { status, value, source } shape
    // as laundry above, merged onto comparison_properties.fact_states by the
    // scrape route, never overwritten with false (absence isn't inferred).
    ...amenityFacts,
  };
}
