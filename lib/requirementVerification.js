// Hard requirements only create penalties from confirmed facts. Listing-derived
// estimates remain questions, never inferred violations.
const KNOWN_FACT_STATUSES = new Set(['confirmed_present', 'confirmed_absent']);

const RULES = {
  'In-unit laundry': {
    factKey: 'laundry',
    meets: (value) => value === 'in_unit',
    conflict: 'In-unit laundry is not available',
    unknown: 'In-unit laundry is not confirmed',
    question: 'Is laundry in this specific unit, shared in the building, or unavailable?',
  },
  Dishwasher: {
    factKey: 'dishwasher',
    meets: Boolean,
    conflict: 'Dishwasher is not available',
    unknown: 'Dishwasher is not confirmed',
    question: 'Does this specific unit include a dishwasher?',
  },
  'Outdoor space': {
    factKey: 'outdoor_space',
    meets: Boolean,
    conflict: 'Outdoor space is not available',
    unknown: 'Outdoor space is not confirmed',
    question: 'Does this unit or building include usable outdoor space, and is it private or shared?',
  },
  'Central A/C': {
    factKey: 'central_ac',
    meets: Boolean,
    conflict: 'Central A/C is not available',
    unknown: 'Central A/C is not confirmed',
    question: 'Does this specific unit have central air conditioning?',
  },
  'Doorman / secure entry': {
    factKey: 'secure_entry',
    meets: Boolean,
    conflict: 'Doorman or controlled entry is not available',
    unknown: 'Doorman or controlled entry is not confirmed',
    question: 'Does the building have a doorman or controlled secure entry?',
  },
  'Gym or fitness room': {
    factKey: 'building_gym',
    meets: Boolean,
    conflict: 'Building gym is not available',
    unknown: 'Building gym is not confirmed',
    question: 'Does the building include an on-site gym or fitness room, and is there an extra fee?',
  },
  'Storage unit': {
    factKey: 'storage',
    meets: Boolean,
    conflict: 'Storage is not available',
    unknown: 'Storage availability is not confirmed',
    question: 'Is a storage unit included or available, and does it cost extra?',
  },
  'Natural light / big windows': {
    factKey: 'natural_light',
    meets: Boolean,
    conflict: 'Natural light requirement is not met',
    unknown: 'Natural light needs an in-person check',
    question: 'During a daytime viewing, does this unit get enough natural light for your needs?',
  },
  'Home office space': {
    factKey: 'home_office_space',
    meets: Boolean,
    conflict: 'Dedicated home-office space is not available',
    unknown: 'Home-office space is not confirmed',
    question: 'Is there a practical space for a home-office setup in this specific unit?',
  },
  'No A/C': {
    factKey: 'air_conditioning',
    meets: Boolean,
    conflict: 'Air conditioning is not available',
    unknown: 'Air-conditioning availability is not confirmed',
    question: 'Does this specific unit include any air conditioning, and what type is it?',
  },
  'Loud street noise': {
    factKey: 'quiet_enough',
    meets: Boolean,
    conflict: 'Street or building noise is a concern',
    unknown: 'Noise needs an in-person check',
    question: 'With the windows closed, is street or building noise clearly noticeable inside the unit during the day or evening?',
  },
  'Below-grade / basement unit': {
    factKey: 'below_grade',
    meets: (value) => value === false,
    conflict: 'This is a below-grade or basement unit',
    unknown: 'Below-grade/basement status is not confirmed',
    question: 'Is any part of this specific unit below street or ground level?',
  },
  'Shared laundry only': {
    factKey: 'laundry',
    meets: (value) => value !== 'shared',
    conflict: 'Only shared laundry is available',
    unknown: 'Laundry setup is not confirmed',
    question: 'Is laundry in this specific unit, shared in the building, or unavailable?',
  },
  'No natural light': {
    factKey: 'natural_light',
    meets: Boolean,
    conflict: 'Natural light requirement is not met',
    unknown: 'Natural light needs an in-person check',
    question: 'During a daytime viewing, does this unit get enough natural light for your needs?',
  },
  'Far from public transit': {
    factKey: 'transit_access',
    meets: Boolean,
    conflict: 'Transit access is too far away',
    unknown: 'Walking access to public transit is not confirmed',
    question: 'Is the nearest useful subway or transit stop within an acceptable walk, and what is the actual walking time?',
  },
  'Poor cell reception': {
    factKey: 'cell_reception',
    meets: Boolean,
    conflict: 'Cell reception is poor',
    unknown: 'Cell reception needs an in-person check',
    question: 'When tested inside the main rooms, is cell reception reliable enough?',
  },
  'No reliable high-speed internet': {
    factKey: 'reliable_internet',
    meets: Boolean,
    conflict: 'Reliable high-speed internet is not available',
    unknown: 'Internet availability is not confirmed',
    question: 'Which wired internet providers and connection types are available to this specific unit?',
  },
  'No outdoor space': {
    factKey: 'outdoor_space',
    meets: Boolean,
    conflict: 'Outdoor space is not available',
    unknown: 'Outdoor space is not confirmed',
    question: 'Does this unit or building include usable outdoor space, and is it private or shared?',
  },
};

const RULE_ALIASES = {
  'Elevator building': 'Elevator',
  'Bright natural light': 'Natural light / big windows',
  'Walk-up': 'Walk-up (no elevator)',
  'Shared laundry': 'Shared laundry only',
  'Basement / ground floor': 'Below-grade / basement unit',
  'Busy or noisy street': 'Loud street noise',
  'Loud inside the apartment': 'Loud street noise',
  'Long walk to transit': 'Far from public transit',
};

function normalized(value) {
  return String(value ?? '').trim().toLowerCase();
}

function propertyFact(property, factKey) {
  const fact = property?.fact_states?.[factKey];
  if (!fact || !KNOWN_FACT_STATUSES.has(fact.status) || fact.value == null) return null;
  return fact.value;
}

function selectedItems(profile = {}) {
  return [
    ...(profile.must_haves ?? []).map((label) => ({ label, kind: 'must_have' })),
    ...(profile.avoid_conditions ?? []).map((label) => ({ label, kind: 'dealbreaker' })),
  ].filter(({ label }) => !['parking', 'pet-friendly'].includes(normalized(label)));
}

export function selectedRequirementChecks(property, profile = {}) {
  return selectedItems(profile).map(({ label, kind }) => {
    const rule = RULES[label] ?? RULES[RULE_ALIASES[label]];
    if (!rule) {
      return {
        label,
        kind,
        status: 'unknown',
        message: `${label} is not confirmed`,
        question: kind === 'must_have'
          ? `Can you confirm whether this property meets this requirement: ${label}?`
          : `Can you confirm whether this property avoids this dealbreaker: ${label}?`,
      };
    }

    const value = propertyFact(property, rule.factKey);
    if (value == null) {
      return { label, kind, status: 'unknown', message: rule.unknown, question: rule.question };
    }
    return rule.meets(value)
      ? { label, kind, status: 'meets', message: label, question: null }
      : { label, kind, status: 'conflicts', message: rule.conflict, question: null };
  });
}

function petDescription(profile) {
  const details = profile.pet_details ?? {};
  const type = details.type && details.type !== 'other' ? details.type : 'pet';
  return details.notes ? `${type} (${details.notes})` : type;
}

function parkingDescription(profile) {
  return {
    on_site_required: 'on-site parking',
    nearby_paid_ok: 'nearby paid parking',
    street_ok: 'street parking',
  }[profile.parking_preferences?.type] ?? 'parking';
}

export function verificationQuestionsForProfile(property, profile = {}) {
  const questions = selectedRequirementChecks(property, profile)
    .filter((check) => check.status === 'unknown')
    .map((check) => check.question);

  const hasPetNeed = profile.has_pet || (profile.must_haves ?? []).some((item) => /pet-friendly/i.test(item));
  if (hasPetNeed && !property.pet_policy) {
    questions.unshift(`Does the pet policy allow this renter’s ${petDescription(profile)}, and what restrictions or fees apply?`);
  }

  const hasParkingNeed = profile.needs_parking || (profile.must_haves ?? []).some((item) => /parking/i.test(item));
  if (hasParkingNeed && !property.parking_info) {
    questions.unshift(`Is ${parkingDescription(profile)} available, and what is the monthly cost?`);
  }

  return [...new Set(questions.filter(Boolean))];
}

export const VERIFIABLE_FACT_KEYS = [
  'laundry',
  'dishwasher',
  'outdoor_space',
  'central_ac',
  'air_conditioning',
  'secure_entry',
  'building_gym',
  'storage',
  'natural_light',
  'home_office_space',
  'quiet_enough',
  'below_grade',
  'transit_access',
  'cell_reception',
  'reliable_internet',
  'pool',
  'hot_tub',
  'bike_storage',
  'package_service',
  'business_center',
  'rooftop_deck',
  'private_outdoor_space',
  'hardwood_floors',
];

export const LISTING_EXTRACTABLE_FACT_KEYS = [
  'laundry',
  'dishwasher',
  'outdoor_space',
  'central_ac',
  'air_conditioning',
  'secure_entry',
  'building_gym',
  'storage',
  'home_office_space',
  'below_grade',
  'pool',
  'hot_tub',
  'bike_storage',
  'package_service',
  'business_center',
  'rooftop_deck',
  'private_outdoor_space',
  'hardwood_floors',
];
