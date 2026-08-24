import { askClaudeStructured } from '@/lib/anthropic';
import {
  DecisionInputInterpretationSchema,
  DecisionInputModelOutputSchema,
} from '@/lib/ai/contracts';
import { INTERPRET_DECISION_INPUT_SYSTEM as SYSTEM } from '@/lib/prompts';
import { computeAllCostLineItems, summarizeCosts } from '@/lib/costEngine';

export function normalizeDecisionInputOutput(value) {
  const operations = [];

  if (value.budget) operations.push({ op: 'set_budget', ...value.budget });
  if (value.commute_destination) {
    operations.push({ op: 'set_commute_destination', ...value.commute_destination });
  }
  operations.push(
    ...value.requirements.map((item) => ({ op: 'upsert_requirement', ...item })),
    ...value.requirement_strength_updates.map((item) => ({ op: 'update_requirement_strength', ...item })),
    ...value.pairwise_preferences.map((item) => ({ op: 'upsert_pairwise_preference', ...item })),
    ...value.requirement_exceptions.map((item) => ({ op: 'add_requirement_exception', ...item })),
    ...value.removed_requirements.map((item) => ({ op: 'remove_requirement', ...item })),
  );

  return DecisionInputInterpretationSchema.parse({
    intent: value.intent,
    reply: value.reply,
    patch: { operations: operations.slice(0, 8) },
    answered_choice_id: value.answered_choice_id,
    needs_clarification: value.needs_clarification,
    clarification_reason: value.clarification_reason,
  });
}

function listingDecisionFacts(property, index, profile) {
  const monthlyItems = computeAllCostLineItems(property, profile)
    .filter((item) => item.category === 'monthly');
  const costs = summarizeCosts(monthlyItems, profile);
  const fact = (field) => ({
    status: property.fact_states?.[field]?.status ?? 'unknown',
    value: property.fact_states?.[field]?.value ?? null,
  });
  return {
    label: property.label ?? String.fromCharCode(65 + index),
    total_monthly_cost: {
      minimum: costs.monthlyMin,
      maximum: costs.monthlyMax,
      unresolved_items: monthlyItems.filter((item) => item.source === 'needs_confirmation').map((item) => item.label),
      line_items: monthlyItems.map((item) => ({
        label: item.label,
        source: item.source,
        minimum: item.amount_min,
        maximum: item.amount_max,
      })),
    },
    commute: fact('commute'),
    air_conditioning: fact('air_conditioning'),
    laundry: fact('laundry'),
  };
}

export function decisionTurnGroundingContext({ profile, question = null, properties = [], state = {} }) {
  return {
    profile: {
      monthly_budget: profile?.monthly_budget ?? null,
      monthly_budget_semantics: 'total monthly housing cost, including rent and recurring utilities/parking/pet/insurance charges',
      budget_context: profile?.free_text_notes ?? null,
      commute_destination: profile?.commute_destination_address ?? null,
      structured_requirements: profile?.structured_requirements ?? [],
      pairwise_preferences: profile?.pairwise_preferences ?? [],
    },
    listings: properties.map((property, index) => listingDecisionFacts(property, index, profile)),
    current_question: question ? {
      message: question.message,
      choices: question.options.map((option) => ({ id: option.id, label: option.label, profile_patch: option.profile_patch })),
    } : null,
    analysis: {
      confirmed_conflicts: state.confirmed_conflicts ?? [],
      meaningful_differences: state.meaningful_differences ?? [],
      unknowns: state.unknowns ?? {},
    },
  };
}

export async function interpretDecisionInput({ text, profile, question = null, properties = [], state = {} }) {
  const context = decisionTurnGroundingContext({ profile, question, properties, state });
  const output = await askClaudeStructured({
    system: SYSTEM,
    prompt: `Grounding context:
${JSON.stringify(context, null, 2)}

Renter statement: ${JSON.stringify(text)}

Return every top-level field in this grouped shape. Use null or [] when a group has no update:
{
  "intent": "answer_question" | "update_profile" | "answer_current_question" | "answer_and_update" | "clarify",
  "reply": "Rae's direct, friendly user-facing response",
  "budget": null | { "value": 2800, "evidence_text": "exact renter phrase; value is the total monthly housing-cost ceiling" },
  "commute_destination": null | { "value": "123 Main St", "evidence_text": "exact renter phrase" },
  "requirements": [{ "requirement": { "id": "conversation_ac", "field": "monthly_rent" | "commute" | "air_conditioning" | "laundry", "kind": "requirement" | "dealbreaker", "strength": "firm" | "preference", "desired_value": <string|number|boolean, optional>, "prohibited_values": [<string|number|boolean>, optional], "label": "short human label", "exceptions": [], "source": "conversation", "evidence_text": "exact renter phrase" }, "evidence_text": "exact renter phrase" }],
  "requirement_strength_updates": [{ "requirement_id": "...", "strength": "firm" | "preference", "evidence_text": "exact renter phrase" }],
  "pairwise_preferences": [{ "preference": { "id": "monthly_rent_vs_commute", "left": "monthly_rent" | "commute" | "air_conditioning" | "laundry", "right": "monthly_rent" | "commute" | "air_conditioning" | "laundry", "preferred": "monthly_rent" | "commute" | "air_conditioning" | "laundry" | "balanced", "tolerance": null | { "field": "monthly_rent" | "commute" | "air_conditioning" | "laundry", "amount": 200, "unit": "usd_month" | "minutes_each_way" }, "source": "conversation", "evidence_text": "exact renter phrase" }, "evidence_text": "exact renter phrase" }],
  "requirement_exceptions": [{ "requirement_id": "...", "exception": { "allowed_value": <string|number|boolean>, "when": { "field": "monthly_rent" | "commute" | "air_conditioning" | "laundry", "operator": "lt" | "lte" | "gt" | "gte" | "equals", "value": <string|number|boolean> } }, "evidence_text": "exact renter phrase" }],
  "removed_requirements": [{ "requirement_id": "...", "evidence_text": "exact renter phrase" }],
  "answered_choice_id": null,
  "needs_clarification": false,
  "clarification_reason": null
}

Use at most 8 updates total across all groups. The internal field monthly_rent and requirement id monthly_budget both mean total recurring monthly housing cost, not listed rent alone. Preserve existing ids when updating existing items. For a conditional budget, add an exception to monthly_budget rather than replacing the base ceiling. For other new requirements, use a stable id like "conversation_ac". If the statement directly answers the current Rae question, set answered_choice_id to exactly one supplied choice id. Otherwise leave it null. For answer_question, return no patch, answered_choice_id null, needs_clarification false, and answer in reply.`,
    schema: DecisionInputModelOutputSchema,
    maxTokens: 900,
  });

  return normalizeDecisionInputOutput(output);
}
