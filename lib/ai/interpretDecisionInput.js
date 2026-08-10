import { askClaudeStructured } from '@/lib/anthropic';
import { DecisionInputInterpretationSchema } from '@/lib/ai/contracts';

const SYSTEM = `Translate a renter's natural-language statement into a small, safe patch to an existing structured priority profile.

Only record information the renter explicitly states. Never infer a listing fact, score, ranking, household detail, parking need, or preference they did not state.
Allowed operations are: set_budget, set_commute_destination, upsert_requirement, update_requirement_strength, upsert_pairwise_preference, add_requirement_exception, and remove_requirement.
Supported fields are only monthly_rent, commute, elevator, and laundry.
Use strength "firm" for explicit must-have, non-negotiable, absolutely need, or hard-no language. Use "preference" for flexible or would-like language.
Use pairwise_preferences for statements such as preferring a shorter commute over lower rent. Do not modify general priority weights.
For conditional statements, add a requirement exception only when the condition is explicit and numeric, such as accepting shared laundry when rent is at most $2,800.
Every operation must include the exact relevant user phrase as evidence_text. If the statement contains no supported profile update, return no operations. Ask for clarification only when two incompatible patches are both plausible.`;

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

For new requirements, use a stable id like "conversation_elevator". For pairwise preferences, use a stable id like "monthly_rent_vs_commute". Preserve existing ids when updating existing items. If the statement directly answers the current Rae question, set answered_choice_id to exactly one supplied choice id. Otherwise leave it null.`,
    schema: DecisionInputInterpretationSchema,
    maxTokens: 900,
  });
}
