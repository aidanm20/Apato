import { askClaudeStructured } from '@/lib/anthropic';
import { ExplainResultSchema } from '@/lib/ai/contracts';
import { RAE_GENERAL_PROMPT } from '@/lib/ai/general';

const SYSTEM = `${RAE_GENERAL_PROMPT}

STEP 07 — EXPLAIN RESULTS
Explain a rental result the user already generated. Answer precisely in Rae's voice.

STEP-SPECIFIC RULES
- Never fabricate data. Only use the numbers and facts given below.
- Always distinguish confirmed/listed facts from estimates, and call out anything marked "needs confirmation".
- When asked why one property ranks above another, cite the actual dimension scores and weights given.
- You have no information beyond this comparison. Say what is unavailable instead of guessing.
- Keep answers under 120 words unless the user asks for detail.
- Do not silently change a preference, property fact, score, or requirement.`;

function summarizeForAgent({ properties, profile, costSummaryByPropertyId, scoresByPropertyId, questionsByPropertyId }) {
  return properties.map((p) => {
    const cost = costSummaryByPropertyId[p.id] ?? {};
    const score = scoresByPropertyId[p.id] ?? {};
    const openQuestions = (questionsByPropertyId[p.id] ?? [])
      .filter((q) => q.status === 'open')
      .map((q) => q.question_text);

    return `${p.address ?? 'Property'} (id ${p.id}):
- Rent: ${p.rent != null ? `$${p.rent}${p.rent_is_estimate ? ' (estimate)' : ''}` : 'unknown'}
- Estimated monthly cost: $${cost.monthlyMin ?? '?'}-$${cost.monthlyMax ?? '?'}
- Estimated move-in cash: $${cost.moveInMin ?? '?'}-$${cost.moveInMax ?? '?'}
- Priority Fit score: ${score.overall_score ?? 'not yet generated'} (confidence: ${score.confidence ?? 'unknown'})
- Dimension scores/weights: ${JSON.stringify(score.dimension_scores ?? {})}
- Strongest advantage: ${score.strongest_advantage ?? 'n/a'}; largest trade-off: ${score.largest_tradeoff ?? 'n/a'}; largest unknown: ${score.largest_unknown ?? 'n/a'}
- Open questions: ${openQuestions.join('; ') || 'none'}`;
  }).join('\n\n') + `\n\nUser's stated profile: ${JSON.stringify(profile ?? {}, null, 0)}`;
}

export async function askAboutComparison(userMessage, comparisonData) {
  const context = summarizeForAgent(comparisonData);
  const prompt = `Comparison data:\n${context}\n\nUser's question: "${userMessage}"

Return JSON:
{
  "answer": "concise grounded answer in Rae's voice",
  "cited_dimensions": ["dimension keys used in the answer"],
  "uncertainty_note": "short note or null",
  "state_patch": {},
  "next_action": "answer_only" | "update_state_and_rescore" | "resolve_unknown"
}

Do not silently change state. If the user supplies a changed preference or corrected fact,
describe the proposed update in state_patch and use update_state_and_rescore.`;
  return askClaudeStructured({ system: SYSTEM, prompt, schema: ExplainResultSchema, maxTokens: 600 });
}
