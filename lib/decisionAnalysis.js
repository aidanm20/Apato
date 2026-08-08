import {
  AnalysisResultSchema,
  PropertyFactStateSchema,
  StructuredRequirementSchema,
} from '@/lib/ai/contracts';

const PROPERTY_LABELS = ['A', 'B', 'C'];

function labelFor(property, index) {
  return property.label ?? PROPERTY_LABELS[index] ?? `Property ${index + 1}`;
}

function fact(property, field) {
  const parsed = PropertyFactStateSchema.safeParse(property.fact_states?.[field]);
  if (parsed.success) return parsed.data;

  if (field === 'monthly_rent' && property.rent != null) {
    return {
      status: property.rent_is_estimate ? 'estimated' : 'confirmed_present',
      value: Number(property.rent),
      source: 'listing',
    };
  }

  return { status: 'unknown', value: null };
}

function isKnown(propertyFact) {
  return ['confirmed_present', 'confirmed_absent', 'estimated'].includes(propertyFact.status)
    && propertyFact.value !== null
    && propertyFact.value !== undefined;
}

function normalizeText(value) {
  return String(value ?? '').trim().toLowerCase();
}

export function requirementsFromProfile(profile = {}) {
  const requirements = [];

  for (const requirement of profile.structured_requirements ?? []) {
    const parsed = StructuredRequirementSchema.safeParse(requirement);
    if (parsed.success) requirements.push(parsed.data);
  }

  for (const item of profile.must_haves ?? []) {
    const text = normalizeText(item);
    if (text.includes('elevator')) {
      requirements.push({
        id: 'must_have_elevator', field: 'elevator', kind: 'requirement', strength: 'firm', desired_value: true, label: 'Elevator',
      });
    }
    if (text.includes('in-unit laundry') || text.includes('in unit laundry')) {
      requirements.push({
        id: 'must_have_in_unit_laundry', field: 'laundry', kind: 'requirement', strength: 'firm', desired_value: 'in_unit', label: 'In-unit laundry',
      });
    }
  }

  for (const item of profile.avoid_conditions ?? []) {
    const text = normalizeText(item);
    if (text.includes('walk-up') || text.includes('no elevator')) {
      requirements.push({
        id: 'dealbreaker_no_elevator', field: 'elevator', kind: 'dealbreaker', strength: 'firm', prohibited_values: [false], label: 'No elevator',
      });
    }
    if (text.includes('shared laundry')) {
      requirements.push({
        id: 'dealbreaker_shared_laundry', field: 'laundry', kind: 'dealbreaker', strength: 'firm', prohibited_values: ['shared'], label: 'Shared laundry',
      });
    }
  }

  return [...new Map(requirements.map((requirement) => [requirement.id, requirement])).values()];
}

function valuesDiffer(values) {
  return new Set(values.map((value) => JSON.stringify(value))).size > 1;
}

function money(value) {
  return `$${Number(value).toLocaleString('en-US')}`;
}

function buildDifferences(properties) {
  const differences = [];
  const labeled = properties.map((property, index) => ({ property, label: labelFor(property, index) }));

  const rentValues = labeled.map(({ property, label }) => ({ label, fact: fact(property, 'monthly_rent') }));
  if (rentValues.every(({ fact: value }) => isKnown(value))) {
    const numeric = rentValues.map(({ fact: value }) => Number(value.value));
    const min = Math.min(...numeric);
    const max = Math.max(...numeric);
    if (max - min >= 50) {
      const cheaper = rentValues[numeric.indexOf(min)].label;
      const pricier = rentValues[numeric.indexOf(max)].label;
      differences.push({
        id: 'monthly_rent_difference',
        dimension: 'monthly_rent',
        summary: `${pricier} is ${money(max - min)} more per month than ${cheaper}.`,
        property_values: Object.fromEntries(rentValues.map(({ label, fact: value }) => [label, value.value])),
        decision_impact: Math.min(1, (max - min) / 500),
      });
    }
  }

  const commuteValues = labeled.map(({ property, label }) => ({ label, fact: fact(property, 'commute') }));
  if (commuteValues.every(({ fact: value }) => isKnown(value))) {
    const numeric = commuteValues.map(({ fact: value }) => Number(value.value));
    const min = Math.min(...numeric);
    const max = Math.max(...numeric);
    if (max - min >= 5) {
      const faster = commuteValues[numeric.indexOf(min)].label;
      differences.push({
        id: 'commute_difference',
        dimension: 'commute',
        summary: `${faster} saves about ${Math.round(max - min)} minutes each way.`,
        property_values: Object.fromEntries(commuteValues.map(({ label, fact: value }) => [label, value.value])),
        decision_impact: Math.min(1, (max - min) / 25),
      });
    }
  }

  for (const dimension of ['elevator', 'laundry']) {
    const facts = labeled.map(({ property, label }) => ({ label, fact: fact(property, dimension) }));
    if (facts.every(({ fact: value }) => isKnown(value)) && valuesDiffer(facts.map(({ fact: value }) => value.value))) {
      differences.push({
        id: `${dimension}_difference`,
        dimension,
        summary: `${dimension === 'laundry' ? 'Laundry setup' : 'Elevator availability'} differs between the properties.`,
        property_values: Object.fromEntries(facts.map(({ label, fact: value }) => [label, value.value])),
        decision_impact: dimension === 'laundry' ? 0.45 : 0.65,
      });
    }
  }

  return differences;
}

function requirementSatisfied(propertyFact, requirement) {
  if (requirement.kind === 'dealbreaker') {
    return !(requirement.prohibited_values ?? []).some((value) => value === propertyFact.value);
  }
  return propertyFact.value === requirement.desired_value;
}

function buildRequirementFindings(properties, profile) {
  const confirmedConflicts = [];
  const criticalUnknowns = [];
  const requirements = requirementsFromProfile(profile).filter((requirement) => requirement.strength === 'firm');

  properties.forEach((property, index) => {
    const propertyLabel = labelFor(property, index);

    if (profile.monthly_budget && property.rent != null && Number(property.rent) > Number(profile.monthly_budget)) {
      confirmedConflicts.push({
        id: `budget_${property.id}`,
        property_id: String(property.id),
        field: 'monthly_rent',
        requirement_id: 'monthly_budget',
        summary: `${propertyLabel} is ${money(Number(property.rent) - Number(profile.monthly_budget))} over the firm monthly budget.`,
      });
    }

    for (const requirement of requirements) {
      const propertyFact = fact(property, requirement.field);
      if (!isKnown(propertyFact) || propertyFact.status === 'conflicting') {
        criticalUnknowns.push({
          id: `${requirement.id}_${property.id}`,
          property_id: String(property.id),
          field: requirement.field,
          requirement_id: requirement.id,
          summary: `${propertyLabel} does not confirm ${requirement.label.toLowerCase()}.`,
        });
      } else if (!requirementSatisfied(propertyFact, requirement)) {
        confirmedConflicts.push({
          id: `${requirement.id}_${property.id}`,
          property_id: String(property.id),
          field: requirement.field,
          requirement_id: requirement.id,
          summary: `${propertyLabel} conflicts with the firm ${requirement.label.toLowerCase()} rule.`,
        });
      }
    }
  });

  return { confirmedConflicts, criticalUnknowns };
}

function option(id, label, costWeight, commuteWeight, tradeoffValue) {
  return {
    id,
    label,
    profile_patch: {
      priority_weight_updates: {
        monthly_affordability: costWeight,
        commute: commuteWeight,
      },
    },
    decision_state_patch: {
      resolved_tradeoffs: { cost_vs_commute: tradeoffValue },
    },
  };
}

function stateOnlyOption(id, label, resolutionKey, resolutionValue) {
  return {
    id,
    label,
    profile_patch: {},
    decision_state_patch: {
      resolved_tradeoffs: { [resolutionKey]: resolutionValue },
    },
  };
}

function buildConflictQuestion(conflicts, state) {
  const conflict = conflicts.find((item) => !state.resolved_tradeoffs[`conflict_${item.id}`]);
  if (!conflict) return null;
  const resolutionKey = `conflict_${conflict.id}`;
  return {
    id: `question_${resolutionKey}`,
    goal: 'resolve_confirmed_conflict',
    priority: 1,
    decision_impact: 1,
    uncertainty: 0.2,
    user_effort: 'low',
    reason: 'A confirmed fact conflicts with a firm rule.',
    message: `${conflict.summary} Keep that as a hard rule?`,
    options: [
      stateOnlyOption('keep_dealbreaker', 'Keep it as a dealbreaker', resolutionKey, 'keep'),
      stateOnlyOption('reconsider_options', 'Reconsider for these options', resolutionKey, 'reconsider'),
      stateOnlyOption('mark_poor_fits', 'Mark as a poor fit', resolutionKey, 'poor_fit'),
    ],
  };
}

function buildUnknownQuestion(unknowns, state) {
  const unknown = unknowns.find((item) => !state.resolved_tradeoffs[`unknown_${item.id}`]);
  if (!unknown) return null;
  const resolutionKey = `unknown_${unknown.id}`;
  return {
    id: `question_${resolutionKey}`,
    goal: 'resolve_critical_unknown',
    priority: 3,
    decision_impact: 0.75,
    uncertainty: 1,
    user_effort: 'low',
    reason: 'An unknown fact affects a firm requirement.',
    message: `${unknown.summary} Should we treat that as critical to verify?`,
    options: [
      stateOnlyOption('verify_first', 'Yes, verify first', resolutionKey, 'verify_first'),
      stateOnlyOption('keep_unresolved', 'Keep it unresolved', resolutionKey, 'unresolved'),
      stateOnlyOption('requirement_flexible', 'This is flexible', resolutionKey, 'flexible'),
    ],
  };
}

function buildTradeoffQuestion(differences, state) {
  if (state.resolved_tradeoffs.cost_vs_commute) return null;
  const rent = differences.find((difference) => difference.dimension === 'monthly_rent');
  const commute = differences.find((difference) => difference.dimension === 'commute');
  if (!rent || !commute) return null;

  const rentEntries = Object.entries(rent.property_values);
  const commuteEntries = Object.entries(commute.property_values);
  const [cheaperLabel, cheaperRent] = rentEntries.reduce((best, entry) => entry[1] < best[1] ? entry : best);
  const [fasterLabel, fasterCommute] = commuteEntries.reduce((best, entry) => entry[1] < best[1] ? entry : best);
  if (cheaperLabel === fasterLabel) return null;
  const pricierRent = rent.property_values[fasterLabel];
  const slowerCommute = commute.property_values[cheaperLabel];

  return {
    id: 'tradeoff_cost_vs_commute',
    goal: 'resolve_cost_vs_commute',
    priority: 2,
    decision_impact: 0.9,
    uncertainty: 0.9,
    user_effort: 'low',
    reason: 'The cheaper property and faster property are different, so this answer can change the leader.',
    message: `${fasterLabel} is ${money(pricierRent - cheaperRent)} more, but saves about ${Math.round(slowerCommute - fasterCommute)} minutes each way. Which matters more?`,
    options: [
      option('lower_cost', `Save ${money(pricierRent - cheaperRent)}/month`, 5, 1, 'lower_cost'),
      option('shorter_commute', 'Shorter commute', 2, 5, 'shorter_commute'),
      option('about_equal', 'About equal', 4, 4, 'about_equal'),
    ],
  };
}

export function analyzeComparison({ properties, profile = {}, state }) {
  const listingConfirmationRequired = properties.length < 2
    || properties.some((property) => !property.user_confirmed || property.rent == null || Number(property.rent) <= 0);
  const meaningfulDifferences = buildDifferences(properties);
  const { confirmedConflicts, criticalUnknowns } = buildRequirementFindings(properties, profile);

  const candidateQuestions = [];
  const conflictQuestion = buildConflictQuestion(confirmedConflicts, state);
  const unknownQuestion = buildUnknownQuestion(criticalUnknowns, state);
  const tradeoffQuestion = buildTradeoffQuestion(meaningfulDifferences, state);
  if (!listingConfirmationRequired && state.remaining_question_limit > 0 && !state.force_results) {
    if (conflictQuestion) candidateQuestions.push(conflictQuestion);
    if (tradeoffQuestion) candidateQuestions.push(tradeoffQuestion);
    if (unknownQuestion) candidateQuestions.push(unknownQuestion);
  }

  const hasUnresolvedQuestion = candidateQuestions.length > 0;
  const canSkipQuestions = state.force_results || state.remaining_question_limit === 0 || !hasUnresolvedQuestion;
  const readiness = listingConfirmationRequired
    ? 0.3
    : criticalUnknowns.length > 0
      ? 0.64
      : hasUnresolvedQuestion
        ? 0.74
        : 0.88;
  const rankingStability = listingConfirmationRequired
    ? 0.2
    : hasUnresolvedQuestion
      ? 0.56
      : confirmedConflicts.length > 0 || criticalUnknowns.length > 0
        ? 0.72
        : 0.86;

  return AnalysisResultSchema.parse({
    mode: 'comparison',
    meaningful_differences: meaningfulDifferences,
    confirmed_conflicts: confirmedConflicts,
    critical_unknowns: criticalUnknowns,
    candidate_questions: candidateQuestions,
    readiness,
    ranking_stability: rankingStability,
    can_skip_questions: canSkipQuestions,
    listing_confirmation_required: listingConfirmationRequired,
  });
}
