// Categorizes raw amenity/feature label strings (however a source happens to
// phrase them — Zillow enum tokens, prose nouns, manual-entry checkboxes)
// into the same building/unit grouping Zillow itself shows on a listing
// page. Purely for display (comparison_properties.amenities) — the small
// subset that also feeds must-have/dealbreaker matching is derived
// separately via AMENITY_TO_FACT_KEY into fact_states (see
// requirementVerification.js's VERIFIABLE_FACT_KEYS).

export const AMENITY_TAXONOMY = {
  building: {
    'Community Rooms': ['business center', 'fitness center', 'game room', 'library', 'lounge', 'clubhouse'],
    'Fitness & Sports': ['basketball court', 'hot tub', 'sauna', 'swimming pool', 'pool', 'tennis', 'yoga'],
    'Outdoor Common Areas': ['barbecue', 'bbq', 'deck', 'garden', 'sundeck', 'roof deck', 'sun deck', 'courtyard'],
    'Services & Facilities': ['bicycle storage', 'bike storage', 'elevator', 'package service', 'package acceptance', 'storage space', 'doorman', 'concierge'],
  },
  unit: {
    Appliances: ['dishwasher', 'dryer', 'microwave', 'washer', 'refrigerator', 'range', 'oven'],
    Cooling: ['air conditioning', 'central air'],
    Flooring: ['hardwood', 'carpet', 'tile'],
    Other: ['private outdoor space', 'balcony', 'patio', 'fireplace', 'walk-in closet'],
  },
};

// Amenity label (lowercase, matched by substring) -> the fact_states key it
// should also set to confirmed_present, for the subset worth scoring
// must-haves/dealbreakers against. Anything not listed here still lands in
// the amenities catalog, just isn't tracked as a scorable fact.
export const AMENITY_TO_FACT_KEY = {
  'swimming pool': 'pool',
  pool: 'pool',
  'hot tub': 'hot_tub',
  'bicycle storage': 'bike_storage',
  'bike storage': 'bike_storage',
  'package service': 'package_service',
  'package acceptance': 'package_service',
  'business center': 'business_center',
  sundeck: 'rooftop_deck',
  'sun deck': 'rooftop_deck',
  'roof deck': 'rooftop_deck',
  'private outdoor space': 'private_outdoor_space',
  hardwood: 'hardwood_floors',
  'air conditioning': 'air_conditioning',
  'central air': 'air_conditioning',
};

function findCategory(section, label) {
  const text = label.toLowerCase();
  for (const [category, keywords] of Object.entries(AMENITY_TAXONOMY[section])) {
    if (category === 'Other') continue;
    if (keywords.some((kw) => text.includes(kw))) return category;
  }
  return 'Other';
}

// Buckets a flat list of amenity labels into the building/unit catalog
// shape. `section` ('building' | 'unit') lets the caller tell us which side
// of the taxonomy a given source's labels belong to when that isn't
// otherwise obvious (Zillow separates the two itself); labels that don't
// match a known category still get kept, under "Other", rather than dropped.
export function categorizeAmenities(labels = [], section = 'building') {
  const catalog = {};
  for (const raw of labels) {
    const label = String(raw ?? '').trim();
    if (!label) continue;
    const category = findCategory(section, label);
    if (!catalog[category]) catalog[category] = [];
    if (!catalog[category].includes(label)) catalog[category].push(label);
  }
  return catalog;
}

// Derives the Tier-1 fact_states entries implied by an amenities catalog
// (either section, or both merged) — e.g. a "Swimming Pool" entry anywhere
// sets fact_states.pool = confirmed_present. Only ever asserts presence;
// absence is never inferred from an amenity simply not being listed.
export function deriveAmenityFacts(catalog = {}, source = 'listing') {
  const facts = {};
  const allLabels = [
    ...Object.values(catalog.building ?? {}).flat(),
    ...Object.values(catalog.unit ?? {}).flat(),
  ];
  for (const label of allLabels) {
    const text = String(label).toLowerCase();
    for (const [keyword, factKey] of Object.entries(AMENITY_TO_FACT_KEY)) {
      // Whole-word match (optional plural) so e.g. "Carpool" isn't a pool.
      if (new RegExp(`\\b${keyword}s?\\b`).test(text)) {
        facts[factKey] = { status: 'confirmed_present', value: true, source, source_text: label };
      }
    }
  }
  return facts;
}
