import { askClaudeStructured } from '@/lib/anthropic';
import { DecisionInputInterpretationSchema } from '@/lib/ai/contracts';
import { INTERPRET_DECISION_INPUT_SYSTEM as SYSTEM } from '@/lib/prompts';

export async function interpretDecisionInput({ text, profile, question = null }) {
  return askClaudeStructured({
    system: SYSTEM,
    prompt: `Current structured profile:
${JSON.stringify({
    monthly_budget: profile?.monthly_budget ?? null,
    commute_destination: profile?.commute_destination_address ?? null,
    structured_requirements: profile?.structured_requirements ?? [],
    pairwise_preferences: profile?.pairwise_preferences ?? [],
  })}

Current Rae question, if any:
${JSON.stringify(question ? {
    message: question.message,
    choices: question.options.map((option) => ({ id: option.id, label: option.label, profile_patch: option.profile_patch })),
  } : null)}

Renter statement: ${JSON.stringify(text)}

Return JSON matching:
{
  "patch": { "operations": [] },
  "answered_choice_id": null,
  "needs_clarification": false,
  "clarification_reason": null
}

Every entry in "operations" must be EXACTLY one of the following shapes — no other keys are allowed, and "evidence_text" (the exact renter phrase) is required on every operation:
{ "op": "set_budget", "value": 2800, "evidence_text": "..." }
{ "op": "set_commute_destination", "value": "123 Main St", "evidence_text": "..." }
{ "op": "upsert_requirement", "requirement": { "id": "conversation_elevator", "field": "monthly_rent" | "commute" | "elevator" | "laundry", "kind": "requirement" | "dealbreaker", "strength": "firm" | "preference", "desired_value": <any, optional>, "prohibited_values": [<any>, optional], "label": "short human label", "exceptions": [], "source": "conversation", "evidence_text": "..." }, "evidence_text": "..." }
{ "op": "update_requirement_strength", "requirement_id": "...", "strength": "firm" | "preference", "evidence_text": "..." }
{ "op": "upsert_pairwise_preference", "preference": { "id": "monthly_rent_vs_commute", "left": "monthly_rent" | "commute" | "elevator" | "laundry", "right": "monthly_rent" | "commute" | "elevator" | "laundry", "preferred": "<left value>" | "<right value>" | "balanced", "tolerance": null | { "field": "...", "amount": 200, "unit": "usd_month" | "minutes_each_way" }, "source": "conversation", "evidence_text": "..." }, "evidence_text": "..." }
{ "op": "add_requirement_exception", "requirement_id": "...", "exception": { "allowed_value": <any>, "when": { "field": "...", "operator": "lt" | "lte" | "gt" | "gte" | "equals", "value": <string|number|boolean> } }, "evidence_text": "..." }
{ "op": "remove_requirement", "requirement_id": "...", "evidence_text": "..." }

For new requirements, use a stable id like "conversation_elevator". For pairwise preferences, use a stable id like "monthly_rent_vs_commute". Preserve existing ids when updating existing items. If the statement directly answers the current Rae question, set answered_choice_id to exactly one supplied choice id. Otherwise leave it null.`,
    schema: DecisionInputInterpretationSchema,
    maxTokens: 900,
  });
}
