import {
  AnalysisResultSchema,
  PropertyFactStateSchema,
  StructuredRequirementSchema,
} from '@/lib/ai/contracts';
import { computeAllCostLineItems, summarizeCosts } from '@/lib/costEngine';

const PROPERTY_LABELS = ['A', 'B', 'C'];
const SUPPORTED_FACTS = ['monthly_rent', 'commute', 'air_conditioning', 'laundry'];

function labelFor(property, index) {
  return property.label ?? PROPERTY_LABELS[index] ?? `Property ${index + 1}`;
}

function fact(property, field, profile = {}) {
  if (field === 'monthly_rent') {
    if (property.rent == null) {
      return PropertyFactStateSchema.parse({ status: 'unknown', value: null });
    }
    const lineItems = computeAllCostLineItems(property, profile);
    const summary = summarizeCosts(lineItems, profile);
    const monthlyItems = lineItems.filter((item) => item.category === 'monthly');
    const unresolved = monthlyItems.filter((item) => item.source === 'needs_confirmation');
    const estimated = monthlyItems.some((item) => ['estimated', 'based_on_needs'].includes(item.source));
    return PropertyFactStateSchema.parse({
      status: property.rent_is_estimate || estimated || unresolved.length ? 'estimated' : 'confirmed_present',
      value: summary.monthlyMax,
      source: 'calculated',
      source_text: unresolved.length
        ? `${unresolved.map((item) => item.label).join(', ')} still need cost confirmation.`
        : 'Rent and known recurring housing costs.',
    });
  }
  const parsed = PropertyFactStateSchema.safeParse(property.fact_states?.[field]);
  if (parsed.success) return parsed.data;
  return PropertyFactStateSchema.parse({ status: 'unknown', value: null });
}

function isKnown(propertyFact) {
  return ['confirmed_present', 'confirmed_absent', 'estimated'].includes(propertyFact.status)
    && propertyFact.value !== null
    && propertyFact.value !== undefined;
}

function normalizeText(value) {
  return String(value ?? '').trim().toLowerCase();
}

function parsedRequirement(input) {
  return StructuredRequirementSchema.parse({
    exceptions: [],
    source: 'legacy',
    evidence_text: null,
    ...input,
  });
}

export function requirementsFromProfile(profile = {}) {
  const structured = (profile.structured_requirements ?? [])
    .map((requirement) => StructuredRequirementSchema.safeParse(requirement))
    .filter((result) => result.success)
    .map((result) => result.data);
  const coveredFields = new Set(structured.map((requirement) => requirement.field));
  const legacy = [];

  for (const item of profile.must_haves ?? []) {
    const text = normalizeText(item);
    if ((text.includes('air conditioning') || /\bac\b/.test(text)) && !coveredFields.has('air_conditioning')) {
      legacy.push(parsedRequirement({
        id: 'must_have_ac', field: 'air_conditioning', kind: 'requirement', strength: 'firm', desired_value: true, label: 'AC',
      }));
      coveredFields.add('air_conditioning');
    }
    if ((text.includes('in-unit laundry') || text.includes('in unit laundry')) && !coveredFields.has('laundry')) {
      legacy.push(parsedRequirement({
        id: 'must_have_in_unit_laundry', field: 'laundry', kind: 'requirement', strength: 'firm', desired_value: 'in_unit', label: 'In-unit laundry',
      }));
      coveredFields.add('laundry');
    }
  }

  for (const item of profile.avoid_conditions ?? []) {
    const text = normalizeText(item);
    if (text.includes('no ac') && !coveredFields.has('air_conditioning')) {
      legacy.push(parsedRequirement({
        id: 'dealbreaker_no_ac', field: 'air_conditioning', kind: 'dealbreaker', strength: 'firm', prohibited_values: [false], label: 'No AC',
      }));
      coveredFields.add('air_conditioning');
    }
    if (text.includes('shared laundry') && !coveredFields.has('laundry')) {
      legacy.push(parsedRequirement({
        id: 'dealbreaker_shared_laundry', field: 'laundry', kind: 'dealbreaker', strength: 'firm', prohibited_values: ['shared'], label: 'Shared laundry',
      }));
      coveredFields.add('laundry');
    }
  }

  return [...structured, ...legacy];
}

function valuesDiffer(values) {
  return new Set(values.map((value) => JSON.stringify(value))).size > 1;
}

function buildDifferences(properties, profile) {
  const differences = [];
  for (const dimension of SUPPORTED_FACTS) {
    const values = properties.map((property) => fact(property, dimension, profile));
    if (!values.every(isKnown) || !valuesDiffer(values.map((value) => value.value))) continue;

    const numeric = values.map((value) => Number(value.value));
    if (dimension === 'monthly_rent' && Math.max(...numeric) - Math.min(...numeric) < 50) continue;
    if (dimension === 'commute' && Math.max(...numeric) - Math.min(...numeric) < 5) continue;
    let decisionImpact = dimension === 'laundry' ? 0.65 : dimension === 'air_conditioning' ? 0.6 : 0.5;
    if (dimension === 'monthly_rent') decisionImpact = Math.min(1, (Math.max(...numeric) - Math.min(...numeric)) / 500);
    if (dimension === 'commute') decisionImpact = Math.min(1, (Math.max(...numeric) - Math.min(...numeric)) / 25);

    differences.push({
      id: `${dimension}_difference`,
      dimension,
      property_values: Object.fromEntries(properties.map((property, index) => [String(property.id), values[index].value])),
      decision_impact: decisionImpact,
    });
  }
  return differences;
}

function conditionMatches(property, condition, profile) {
  const comparedFact = fact(property, condition.field, profile);
  if (!isKnown(comparedFact)) return false;
  const left = comparedFact.value;
  const right = condition.value;
  if (condition.operator === 'equals') return left === right;
  if (condition.operator === 'lt') return Number(left) < Number(right);
  if (condition.operator === 'lte') return Number(left) <= Number(right);
  if (condition.operator === 'gt') return Number(left) > Number(right);
  return Number(left) >= Number(right);
}

function requirementSatisfied(property, propertyFact, requirement, profile) {
  const allowedByException = (requirement.exceptions ?? []).some((exception) => (
    exception.allowed_value === propertyFact.value && conditionMatches(property, exception.when, profile)
  ));
  if (allowedByException) return true;
  if (requirement.kind === 'dealbreaker') {
    return !(requirement.prohibited_values ?? []).some((value) => value === propertyFact.value);
  }
  return propertyFact.value === requirement.desired_value;
}

function makeBudgetRequirement(profile, structuredBudget = null) {
  if (!profile.monthly_budget) return null;
  return parsedRequirement({
    ...(structuredBudget ?? {}),
    id: 'monthly_budget',
    field: 'monthly_rent',
    kind: 'requirement',
    strength: structuredBudget?.strength ?? 'firm',
    desired_value: Number(profile.monthly_budget),
    label: 'Total monthly housing budget',
    source: 'profile',
  });
}

function budgetSatisfied(property, propertyFact, requirement, profile) {
  if (Number(propertyFact.value) <= Number(requirement.desired_value)) return true;
  return (requirement.exceptions ?? []).some((exception) => (
    Number(propertyFact.value) <= Number(exception.allowed_value)
    && conditionMatches(property, exception.when, profile)
  ));
}

function buildFindings(properties, profile) {
  const confirmedConflicts = [];
  const unknownItems = [];
  const profileRequirements = requirementsFromProfile(profile);
  const structuredBudget = profileRequirements.find((requirement) => requirement.id === 'monthly_budget');
  const firmRequirements = profileRequirements.filter((requirement) => (
    requirement.strength === 'firm' && requirement.id !== 'monthly_budget'
  ));
  const budgetRequirement = makeBudgetRequirement(profile, structuredBudget);
  const allRequirements = budgetRequirement?.strength === 'firm'
    ? [budgetRequirement, ...firmRequirements]
    : firmRequirements;

  properties.forEach((property, index) => {
    const propertyLabel = labelFor(property, index);
    for (const requirement of allRequirements) {
      const propertyFact = fact(property, requirement.field, profile);
      if (!isKnown(propertyFact) || propertyFact.status === 'conflicting') {
        unknownItems.push({
          id: `${requirement.id}_${property.id}`,
          property_id: String(property.id),
          property_label: propertyLabel,
          field: requirement.field,
          requirement_id: requirement.id,
          requirement_label: requirement.label,
          classification: requirement.field === 'monthly_rent' ? 'decision_blocking_unknown' : 'verification_unknown',
          reason: requirement.field === 'monthly_rent' ? 'missing_core_fact' : 'firm_requirement_unconfirmed',
        });
        continue;
      }

      const conflicts = requirement.id === 'monthly_budget'
        ? !budgetSatisfied(property, propertyFact, requirement, profile)
        : !requirementSatisfied(property, propertyFact, requirement, profile);
      if (conflicts) {
        confirmedConflicts.push({
          id: `${requirement.id}_${property.id}`,
          property_id: String(property.id),
          property_label: propertyLabel,
          field: requirement.field,
          requirement_id: requirement.id,
          observed_value: propertyFact.value,
        });
      } else if (
        requirement.id === 'monthly_budget'
        && /need cost confirmation/i.test(propertyFact.source_text ?? '')
      ) {
        unknownItems.push({
          id: `monthly_cost_${property.id}`,
          property_id: String(property.id),
          property_label: propertyLabel,
          field: 'monthly_rent',
          requirement_id: requirement.id,
          requirement_label: requirement.label,
          classification: 'verification_unknown',
          reason: 'firm_requirement_unconfirmed',
        });
      }
    }

    for (const field of SUPPORTED_FACTS) {
      const alreadyTracked = unknownItems.some((item) => item.property_id === String(property.id) && item.field === field);
      if (!alreadyTracked && !isKnown(fact(property, field, profile))) {
        unknownItems.push({
          id: `optional_${field}_${property.id}`,
          property_id: String(property.id),
          property_label: propertyLabel,
          field,
          requirement_id: null,
          requirement_label: null,
          classification: field === 'monthly_rent' ? 'decision_blocking_unknown' : 'non_blocking_unknown',
          reason: field === 'monthly_rent' ? 'missing_core_fact' : 'optional_fact_unconfirmed',
        });
      }
    }
  });

  return { confirmedConflicts, unknownItems, requirements: allRequirements };
}

function buildConflictGroups(conflicts, requirements, properties) {
  return requirements.flatMap((requirement) => {
    const grouped = conflicts.filter((conflict) => conflict.requirement_id === requirement.id);
    if (!grouped.length) return [];
    const affected = new Set(grouped.map((conflict) => conflict.property_id));
    const unaffectedAfterLoosening = properties.filter((property) => {
      const otherConflicts = conflicts.filter((conflict) => conflict.property_id === String(property.id) && conflict.requirement_id !== requirement.id);
      return otherConflicts.length === 0;
    });
    return [{
      id: `conflict_group_${requirement.id}`,
      requirement,
      conflicts: grouped,
      affected_property_ids: [...affected],
      affects_all_viable_properties: properties.length > 0 && affected.size === properties.length,
      loosening_materially_reopens_choice: unaffectedAfterLoosening.length >= 2,
    }];
  });
}

function profileWeight(profile, dimension) {
  const keyword = dimension === 'monthly_rent' ? /(rent|cost|budget|afford)/i : new RegExp(dimension, 'i');
  const match = (profile?.priorities ?? []).find((priority) => keyword.test(priority.dimension ?? ''));
  return match?.weight ?? null;
}

function pairwisePreference(profile, left, right) {
  return (profile.pairwise_preferences ?? []).find((preference) => {
    const pair = new Set([preference.left, preference.right]);
    return pair.has(left) && pair.has(right);
  });
}

function bestBenefitEntry(dimension, entries) {
  const amenityRank = dimension === 'laundry'
    ? (value) => ({ none: 0, shared: 1, in_unit: 2 }[value] ?? 0)
    : (value) => value === true ? 1 : 0;
  if (dimension === 'commute') return entries.reduce((best, entry) => Number(entry[1]) < Number(best[1]) ? entry : best);
  return entries.reduce((best, entry) => amenityRank(entry[1]) > amenityRank(best[1]) ? entry : best);
}

function benefitDelta(dimension, cheaperValue, benefitValue) {
  if (dimension === 'commute') return Number(cheaperValue) - Number(benefitValue);
  const rank = dimension === 'laundry'
    ? (value) => ({ none: 0, shared: 1, in_unit: 2 }[value] ?? 0)
    : (value) => value === true ? 1 : 0;
  return rank(benefitValue) - rank(cheaperValue);
}

function buildTradeoffs(differences, properties, profile, requirements) {
  const rent = differences.find((difference) => difference.dimension === 'monthly_rent');
  if (!rent) return [];
  const rentEntries = Object.entries(rent.property_values);
  const cheaper = rentEntries.reduce((best, entry) => Number(entry[1]) < Number(best[1]) ? entry : best);

  return differences
    .filter((difference) => ['commute', 'laundry', 'air_conditioning'].includes(difference.dimension))
    .filter((difference) => !requirements.some((requirement) => requirement.field === difference.dimension && requirement.strength === 'firm'))
    .flatMap((difference) => {
      const benefit = bestBenefitEntry(difference.dimension, Object.entries(difference.property_values));
      if (cheaper[0] === benefit[0]) return [];
      const costDelta = Number(rent.property_values[benefit[0]]) - Number(cheaper[1]);
      const delta = benefitDelta(difference.dimension, difference.property_values[cheaper[0]], benefit[1]);
      if (costDelta <= 0 || delta <= 0) return [];
      const preference = pairwisePreference(profile, 'monthly_rent', difference.dimension);
      const costWeight = profileWeight(profile, 'monthly_rent');
      const benefitWeight = profileWeight(profile, difference.dimension);
      const resolvedByWeights = costWeight != null && benefitWeight != null && Math.abs(costWeight - benefitWeight) >= 2;
      const cheaperProperty = properties.find((property) => String(property.id) === cheaper[0]);
      const benefitProperty = properties.find((property) => String(property.id) === benefit[0]);
      return [{
        id: `tradeoff_monthly_rent_vs_${difference.dimension}`,
        dimensions: ['monthly_rent', difference.dimension],
        cheaper_property_id: cheaper[0],
        cheaper_property_label: labelFor(cheaperProperty, properties.indexOf(cheaperProperty)),
        benefit_property_id: benefit[0],
        benefit_property_label: labelFor(benefitProperty, properties.indexOf(benefitProperty)),
        cost_delta: costDelta,
        benefit_delta: delta,
        benefit_unit: difference.dimension === 'commute' ? 'minutes_each_way' : 'amenity_level',
        decision_impact: difference.dimension === 'commute' ? 0.9 : difference.dimension === 'laundry' ? 0.65 : 0.6,
        resolved_by_profile: Boolean(preference || resolvedByWeights),
      }];
    })
    .sort((a, b) => b.decision_impact - a.decision_impact);
}

function buildPropertyOutcomes(properties, conflicts, unknownItems) {
  return properties.map((property) => {
    const propertyId = String(property.id);
    const propertyConflicts = conflicts.filter((conflict) => conflict.property_id === propertyId);
    const verification = unknownItems.filter((item) => item.property_id === propertyId && item.classification === 'verification_unknown');
    return {
      property_id: propertyId,
      viability: propertyConflicts.length ? 'conflicting_fit' : verification.length ? 'conditional' : 'viable',
      conflict_ids: propertyConflicts.map((conflict) => conflict.id),
      verification_unknown_ids: verification.map((item) => item.id),
    };
  });
}

function buildInterventions({ listingConfirmationRequired, conflictGroups, unknowns, tradeoffs, propertyOutcomes, state }) {
  const interventions = [];
  if (listingConfirmationRequired) {
    interventions.push({ id: 'confirm_listings', type: 'ask_user', reason: 'listing_confirmation', priority: 1 });
  }

  if (unknowns.verification.length) {
    interventions.push({
      id: 'verification_group', type: 'flag_for_verification', reason: 'verification_group', priority: 2, unknown_items: unknowns.verification,
    });
  }

  for (const group of conflictGroups) {
    const shouldAsk = group.affects_all_viable_properties && group.loosening_materially_reopens_choice;
    interventions.push({
      id: `${shouldAsk ? 'ask' : 'auto'}_${group.id}`,
      type: shouldAsk ? 'ask_user' : 'auto_resolve',
      reason: shouldAsk ? 'all_properties_conflict' : 'partial_conflict',
      priority: shouldAsk ? 1 : 2,
      conflict_group: group,
    });
  }

  const viableIds = new Set(propertyOutcomes
    .filter((outcome) => outcome.viability !== 'conflicting_fit')
    .map((outcome) => outcome.property_id));
  const primaryTradeoff = tradeoffs.find((tradeoff) => viableIds.size >= 2
    && viableIds.has(tradeoff.cheaper_property_id)
    && viableIds.has(tradeoff.benefit_property_id));
  for (const tradeoff of tradeoffs) {
    const tradeoffIsBetweenViableOptions = viableIds.size >= 2
      && viableIds.has(tradeoff.cheaper_property_id)
      && viableIds.has(tradeoff.benefit_property_id);
    const shouldAsk = tradeoff.id === primaryTradeoff?.id
      && !tradeoff.resolved_by_profile
      && tradeoffIsBetweenViableOptions;
    interventions.push({
      id: `${shouldAsk ? 'ask' : 'surface'}_${tradeoff.id}`,
      type: shouldAsk ? 'ask_user' : 'surface_tradeoff',
      reason: shouldAsk ? 'unresolved_tradeoff' : 'profile_resolves_tradeoff',
      priority: shouldAsk ? 2 : 4,
      tradeoff,
    });
  }

  const answered = new Set(state.answered_intervention_ids ?? []);
  const active = interventions.filter((intervention) => !answered.has(intervention.id));
  if (!active.some((intervention) => intervention.type === 'ask_user')) {
    active.push({ id: 'analysis_complete', type: 'proceed_to_results', reason: 'analysis_complete', priority: 5 });
  }
  return active.sort((a, b) => a.priority - b.priority);
}

export function analyzeComparison({ properties, profile = {}, state = {} }) {
  const minimumProperties = state.mode === 'single_listing_fit' ? 1 : 2;
  const listingConfirmationRequired = properties.length < minimumProperties
    || properties.some((property) => !property.user_confirmed || property.rent == null || Number(property.rent) <= 0);
  const meaningfulDifferences = buildDifferences(properties, profile);
  const { confirmedConflicts, unknownItems, requirements } = buildFindings(properties, profile);
  const unknowns = {
    decision_blocking: unknownItems.filter((item) => item.classification === 'decision_blocking_unknown'),
    verification: unknownItems.filter((item) => item.classification === 'verification_unknown'),
    non_blocking: unknownItems.filter((item) => item.classification === 'non_blocking_unknown'),
  };
  const conflictGroups = buildConflictGroups(confirmedConflicts, requirements, properties);
  const tradeoffs = buildTradeoffs(meaningfulDifferences, properties, profile, requirements);
  const propertyOutcomes = buildPropertyOutcomes(properties, confirmedConflicts, unknownItems);
  const interventions = buildInterventions({
    listingConfirmationRequired, conflictGroups, unknowns, tradeoffs, propertyOutcomes, state,
  });
  const askUser = interventions.filter((intervention) => intervention.type === 'ask_user');
  const canSkipQuestions = Boolean(state.force_results) || Number(state.remaining_question_limit ?? 2) === 0 || askUser.length === 0;
  const readiness = listingConfirmationRequired ? 0.3 : askUser.length ? 0.74 : unknowns.verification.length ? 0.82 : 0.9;
  const rankingStability = listingConfirmationRequired ? 0.2 : askUser.length ? 0.56 : (confirmedConflicts.length || unknowns.verification.length) ? 0.76 : 0.88;

  return AnalysisResultSchema.parse({
    mode: 'comparison',
    meaningful_differences: meaningfulDifferences,
    confirmed_conflicts: confirmedConflicts,
    unknowns,
    conflict_groups: conflictGroups,
    tradeoffs,
    property_outcomes: propertyOutcomes,
    interventions,
    readiness,
    ranking_stability: rankingStability,
    can_skip_questions: canSkipQuestions,
    listing_confirmation_required: listingConfirmationRequired,
  });
}
