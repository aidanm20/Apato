// Hard requirements only create penalties from confirmed facts. Listing-derived
// estimates remain questions, never inferred violations.
const KNOWN_FACT_STATUSES = new Set(['confirmed_present', 'confirmed_absent']);

const RULES = {
  'In-unit laundry': {
    factKey: 'laundry',
    meets: (value) => value === 'in_unit',
    conflict: (value) => value === 'shared' ? 'This listing has shared laundry' : 'This listing does not have in-unit laundry',
    unknown: 'In-unit laundry is not confirmed',
    question: 'Does this specific unit have in-unit laundry?',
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
    question: 'Does this listing have usable outdoor space?',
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
    question: 'Does this building have a doorman or secure entry?',
  },
  Elevator: {
    factKey: 'elevator',
    meets: Boolean,
    conflict: 'This listing is a walk-up',
    unknown: 'Elevator access is not confirmed',
    question: 'Does this building have an elevator?',
  },
  'Gym or fitness room': {
    factKey: 'building_gym',
    meets: Boolean,
    conflict: 'Building gym is not available',
    unknown: 'Building gym is not confirmed',
    question: 'Does this building have a gym or fitness room?',
  },
  'Storage unit': {
    factKey: 'storage',
    meets: Boolean,
    conflict: 'Storage is not available',
    unknown: 'Storage availability is not confirmed',
    question: 'Is storage available for this unit?',
  },
  'Natural light / big windows': {
    factKey: 'natural_light',
    meets: Boolean,
    conflict: 'Natural light requirement is not met',
    unknown: 'Natural light needs an in-person check',
    question: 'Does this unit get enough natural light?',
  },
  'Home office space': {
    factKey: 'home_office_space',
    meets: Boolean,
    conflict: 'Dedicated home-office space is not available',
    unknown: 'Home-office space is not confirmed',
    question: 'Is there practical space for a home office?',
  },
  'No A/C': {
    factKey: 'air_conditioning',
    meets: Boolean,
    conflict: 'Air conditioning is not available',
    unknown: 'Air-conditioning availability is not confirmed',
    question: 'Does this specific unit have air conditioning?',
  },
  'Loud street noise': {
    factKey: 'quiet_enough',
    meets: Boolean,
    conflict: 'Street or building noise is a concern',
    unknown: 'Noise needs an in-person check',
    question: 'Is street or building noise noticeable inside with the windows closed?',
  },
  'Below-grade / basement unit': {
    factKey: 'below_grade',
    meets: (value) => value === false,
    conflict: 'This is a below-grade or basement unit',
    unknown: 'Below-grade/basement status is not confirmed',
    question: 'Is this a basement or below-grade unit?',
  },
  'Shared laundry only': {
    factKey: 'laundry',
    meets: (value) => value !== 'shared',
    conflict: 'Only shared laundry is available',
    unknown: 'Laundry setup is not confirmed',
    question: 'Is the laundry in-unit, shared, or unavailable?',
  },
  'No natural light': {
    factKey: 'natural_light',
    meets: Boolean,
    conflict: 'Natural light requirement is not met',
    unknown: 'Natural light needs an in-person check',
    question: 'Does this unit get enough natural light?',
  },
  'Far from public transit': {
    factKey: 'transit_access',
    meets: Boolean,
    conflict: 'Transit access is too far away',
    unknown: 'Walking access to public transit is not confirmed',
    question: 'Is the nearest useful transit stop within an acceptable walk?',
  },
  'Poor cell reception': {
    factKey: 'cell_reception',
    meets: Boolean,
    conflict: 'Cell reception is poor',
    unknown: 'Cell reception needs an in-person check',
    question: 'Is cell reception reliable inside the main rooms?',
  },
  'No reliable high-speed internet': {
    factKey: 'reliable_internet',
    meets: Boolean,
    conflict: 'Reliable high-speed internet is not available',
    unknown: 'Internet availability is not confirmed',
    question: 'Is reliable high-speed internet available in this unit?',
  },
  'No outdoor space': {
    factKey: 'outdoor_space',
    meets: Boolean,
    conflict: 'Outdoor space is not available',
    unknown: 'Outdoor space is not confirmed',
    question: 'Does this listing have usable outdoor space?',
  },
};

const RULE_ALIASES = {
  'Air conditioning': 'No A/C',
  'Elevator building': 'Elevator',
  'Bright natural light': 'Natural light / big windows',
  'Walk-up': 'Elevator',
  'Walk-up (no elevator)': 'Elevator',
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
  const mustHaves = profile.must_haves ?? [];
  const hasInUnitLaundryRequirement = mustHaves.some((label) => /in[- ]unit laundry/i.test(label));
  return [
    ...mustHaves.map((label) => ({ label, kind: 'must_have' })),
    ...(profile.avoid_conditions ?? [])
      .filter((label) => !(hasInUnitLaundryRequirement && /shared laundry/i.test(label)))
      .map((label) => ({ label, kind: 'dealbreaker' })),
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
      return { label, kind, field: rule.factKey, status: 'unknown', message: rule.unknown, question: rule.question };
    }
    const conflict = typeof rule.conflict === 'function' ? rule.conflict(value) : rule.conflict;
    return rule.meets(value)
      ? { label, kind, field: rule.factKey, status: 'meets', message: label, question: null }
      : { label, kind, field: rule.factKey, status: 'conflicts', message: conflict, question: null, value };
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
  'elevator',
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
  'elevator',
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
