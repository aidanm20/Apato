import { z } from 'zod';
import { AdaptiveQuestionResultSchema, StructuredRequirementSchema } from '@/lib/ai/contracts';
import { askClaudeStructured } from '@/lib/anthropic';
import { RAE_FIRST_TURN_SYSTEM } from '@/lib/prompts';
import { lifestyleGreetingLine, lifestyleSummaryItems } from '@/lib/lifestyleProfile';
import { homePreferenceLists, homePreferencesFromProfile } from '@/lib/homePreferences';

const FirstTurnMessagesSchema = z.object({
  messages: z.array(z.string().trim().min(1).max(300)).min(2).max(3),
}).strict();

function money(value) {
  return `$${Number(value).toLocaleString('en-US')}`;
}

function preferenceLabel(field) {
  if (field === 'commute') return 'Shorter commute';
  if (field === 'laundry') return 'In-unit laundry';
  if (field === 'elevator') return 'Elevator';
  return 'Lower total monthly cost';
}

export function renderFirstTurnMessages({ questionMessage, observations = [], profile = {}, nextAction }) {
  const greeting = 'Hi, I’m Rae. Let me take a look at your listings and priorities.';
  const lifestyleLine = lifestyleGreetingLine(profile);
  const transition = nextAction === 'ask_question'
    ? 'I have one quick question before we compare them.'
    : nextAction === 'show_results'
      ? observations[0]
        ? 'I’ve got what I need. One thing stands out before we compare them.'
        : 'I’ve got what I need—let’s see how they compare.'
      : null;
  const guidance = [
    lifestyleLine,
    transition,
    observations[0],
    nextAction === 'show_results' ? null : questionMessage,
  ].filter(Boolean).join(' ');
  return [greeting, guidance].filter(Boolean);
}

export function firstTurnGroundingContext({ profile = {}, properties = [], analysis, result }) {
  const lifestyle = lifestyleSummaryItems(profile);
  const home = homePreferenceLists(homePreferencesFromProfile(profile));
  return {
    property_count: properties.length,
    properties: properties.map((property, index) => ({
      label: property.label ?? String.fromCharCode(65 + index),
      monthly_rent: property.rent ?? null,
    })),
    renter: {
      total_monthly_budget: profile.monthly_budget ?? null,
      interests: lifestyle.interests,
      favorite_cuisines: lifestyle.cuisines,
      grocery_habit: lifestyle.groceryHabit,
      home_environment: lifestyle.homeEnvironment,
      must_have: home.must_have,
      nice_to_have: home.nice_to_have,
      must_avoid: home.must_avoid,
      prefer_avoid: home.prefer_avoid,
    },
    confirmed_conflicts: (analysis?.confirmed_conflicts ?? []).map((conflict) => ({
      property_label: conflict.property_label,
      field: conflict.field,
      observed_value: conflict.observed_value,
      requirement_label: conflict.requirement_label,
    })),
    next_action: result?.next_action ?? null,
    decision_question: result?.next_action === 'ask_question' ? result.message : null,
    answer_options: (result?.options ?? []).map((option) => option.label),
  };
}

export async function generateFirstTurnMessages(args) {
  const fallback = renderFirstTurnMessages({
    questionMessage: args.result?.message,
    observations: args.observations,
    profile: args.profile,
    nextAction: args.result?.next_action,
  });
  const context = firstTurnGroundingContext(args);

  try {
    const generated = await askClaudeStructured({
      system: RAE_FIRST_TURN_SYSTEM,
      prompt: `Grounding data:\n${JSON.stringify(context, null, 2)}\n\nReturn { "messages": ["bubble 1", "bubble 2", "optional bubble 3"] }.`,
      schema: FirstTurnMessagesSchema,
      maxTokens: 360,
    });
    const joined = generated.messages.join(' ');
    const asksQuestion = args.result?.next_action === 'ask_question';
    const invalid = !/^Hi, I(?:’|')m Rae\./.test(generated.messages[0])
      || (asksQuestion && !generated.messages.at(-1).includes('?'))
      || /must-check|checklist|unknown fields?|I(?:’|')m an AI/i.test(joined);
    if (invalid) throw new Error('Generated opening did not satisfy the conversation contract.');
    return generated.messages;
  } catch (error) {
    console.error('Could not generate Rae first-turn copy; using deterministic fallback:', error);
    return fallback;
  }
}

function pairwisePatch(tradeoff, preferred, evidenceText) {
  const [left, right] = tradeoff.dimensions;
  return {
    operations: [{
      op: 'upsert_pairwise_preference',
      evidence_text: evidenceText,
      preference: {
        id: `${left}_vs_${right}`,
        left,
        right,
        preferred,
        tolerance: null,
        source: 'chip',
        evidence_text: evidenceText,
      },
    }],
  };
}

function renderTradeoffQuestion(intervention, analysis) {
  const tradeoff = intervention.tradeoff;
  const benefit = tradeoff.dimensions[1];
  let message;
  if (benefit === 'commute') {
    message = `${tradeoff.benefit_property_label} is ${money(tradeoff.cost_delta)} more, but saves about ${Math.round(tradeoff.benefit_delta)} minutes each way. Which matters more?`;
  } else if (benefit === 'laundry') {
    message = `${tradeoff.benefit_property_label} is ${money(tradeoff.cost_delta)} more, but upgrades the laundry setup. Which matters more?`;
  } else {
    message = `${tradeoff.benefit_property_label} is ${money(tradeoff.cost_delta)} more, but has the elevator advantage. Which matters more?`;
  }

  const answeredPatch = { answered_intervention_ids: [intervention.id] };
  return AdaptiveQuestionResultSchema.parse({
    question_id: intervention.id,
    message,
    options: [
      {
        id: 'lower_cost',
        label: `Save ${money(tradeoff.cost_delta)}/month`,
        profile_patch: pairwisePatch(tradeoff, 'monthly_rent', `Selected lower cost over ${preferenceLabel(benefit).toLowerCase()}.`),
        decision_state_patch: answeredPatch,
      },
      {
        id: `prefer_${benefit}`,
        label: preferenceLabel(benefit),
        profile_patch: pairwisePatch(tradeoff, benefit, `Selected ${preferenceLabel(benefit).toLowerCase()} over lower cost.`),
        decision_state_patch: answeredPatch,
      },
      {
        id: 'balanced',
        label: 'About equal',
        profile_patch: pairwisePatch(tradeoff, 'balanced', 'Selected about equal.'),
        decision_state_patch: answeredPatch,
      },
    ],
    readiness: analysis.readiness,
    next_action: 'ask_question',
    done: false,
  });
}

function renderConflictQuestion(intervention, analysis) {
  const group = intervention.conflict_group;
  const requirement = group.requirement;
  const allAbsentElevators = requirement.field === 'elevator'
    && group.conflicts.every((conflict) => conflict.observed_value === false);
  const allOverBudget = requirement.field === 'monthly_rent'
    && group.conflicts.every((conflict) => Number(conflict.observed_value) > Number(requirement.desired_value));
  const subject = group.conflicts.length === 2 ? 'Both' : 'All three';
  const message = allOverBudget
    ? `I’m sorry—${subject.toLowerCase()} options are over your total monthly budget. Do you want to keep that limit firm, or compare them anyway?`
    : allAbsentElevators
      ? `${subject} are walk-ups, which hits one of your hard nos; keep that rule, or compare them anyway?`
      : `${subject} options miss your ${requirement.label.toLowerCase()} must-have; keep that rule, or compare them anyway?`;
  const flexibleRequirement = StructuredRequirementSchema.parse({
    ...requirement,
    strength: 'preference',
    source: 'conversation',
    evidence_text: 'Selected compare anyway.',
  });
  return AdaptiveQuestionResultSchema.parse({
    question_id: intervention.id,
    message,
    options: [
      {
        id: 'keep_firm',
        label: 'Keep it firm',
        profile_patch: { operations: [] },
        decision_state_patch: { answered_intervention_ids: [intervention.id] },
      },
      {
        id: 'make_flexible',
        label: 'Compare them anyway',
        profile_patch: {
          operations: [{
            op: 'upsert_requirement',
            requirement: flexibleRequirement,
            evidence_text: 'Selected compare anyway.',
          }],
        },
        decision_state_patch: { answered_intervention_ids: [intervention.id] },
      },
    ],
    readiness: analysis.readiness,
    next_action: 'ask_question',
    done: false,
  });
}

export function renderAskUser(intervention, analysis) {
  if (intervention.reason === 'unresolved_tradeoff') return renderTradeoffQuestion(intervention, analysis);
  if (intervention.reason === 'all_properties_conflict') return renderConflictQuestion(intervention, analysis);
  return AdaptiveQuestionResultSchema.parse({
    question_id: null,
    message: 'I need one quick check before comparing these. Confirm the core listing details first.',
    options: [],
    readiness: analysis.readiness,
    next_action: 'request_listing_confirmation',
    done: false,
  });
}

export function renderObservations(analysis) {
  const observations = [];
  for (const group of analysis.conflict_groups.filter((item) => !item.affects_all_viable_properties)) {
    const labels = group.conflicts.map((conflict) => conflict.property_label).join(' and ');
    const verb = group.conflicts.length === 1 ? 'is' : 'are';
    if (group.requirement.field === 'monthly_rent') {
      observations.push(`${labels} ${verb} over the total monthly budget you set.`);
    } else if (group.requirement.field === 'elevator') {
      observations.push(`${labels} ${verb} ${group.conflicts.length === 1 ? 'a walk-up' : 'walk-ups'}, which clashes with one of your hard nos.`);
    } else {
      observations.push(`${labels} ${group.conflicts.length === 1 ? 'doesn’t' : 'don’t'} meet your ${group.requirement.label.toLowerCase()} requirement.`);
    }
  }
  return observations;
}

export function renderPatchAcknowledgement(patch) {
  const parts = [];
  for (const operation of patch.operations ?? []) {
    if (operation.op === 'set_budget') parts.push(`total monthly housing budget at ${money(operation.value)}`);
    if (operation.op === 'set_commute_destination') parts.push(`commute to ${operation.value}`);
    if (operation.op === 'upsert_requirement') parts.push(`${operation.requirement.label} as ${operation.requirement.strength === 'firm' ? 'a must-have' : 'flexible'}`);
    if (operation.op === 'update_requirement_strength') parts.push(`that requirement as ${operation.strength === 'firm' ? 'firm' : 'flexible'}`);
    if (operation.op === 'upsert_pairwise_preference') parts.push('your trade-off preference');
    if (operation.op === 'add_requirement_exception') parts.push('that conditional exception');
    if (operation.op === 'remove_requirement') parts.push('that requirement removed');
  }
  if (!parts.length) return null;
  return `I updated ${parts.join(', ')}.`;
}
