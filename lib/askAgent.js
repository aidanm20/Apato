import { askClaudeStructured } from '@/lib/anthropic';
import { ExplainResultSchema } from '@/lib/ai/contracts';

const SYSTEM = `You are the explanation layer for a rental comparison the user already
generated. Answer questions about it precisely.

Rules:
- Never fabricate data. Only use the numbers and facts given below.
- Always distinguish confirmed/listed facts from estimates, and call out anything marked
  "needs confirmation".
- When asked why one property ranks above another, cite the actual dimension scores and
  weights given.
- You are not a real estate agent and have no information beyond what's in this
  comparison — say so if asked something outside that scope.
- Keep answers concise (under 120 words) unless asked for detail.`;

function summarizeForAgent({ properties, profile, costSummaryByPropertyId, scoresByPropertyId, questionsByPropertyId }) {
  return properties.map((p) => {
    const cost = costSummaryByPropertyId[p.id] ?? {};
    const score = scoresByPropertyId[p.id] ?? {};
    const openQuestions = (questionsByPropertyId[p.id] ?? []).filter((q) => q.status === 'open').map((q) => q.question_text);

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
  "answer": "concise grounded answer",
  "cited_dimensions": ["dimension keys used in the answer"],
  "uncertainty_note": "short note or null",
  "state_patch": {},
  "next_action": "answer_only" | "update_state_and_rescore" | "resolve_unknown"
}

Do not silently change state. If the user supplies a changed preference or corrected fact,
describe the proposed update in state_patch and use update_state_and_rescore.`;
  return askClaudeStructured({ system: SYSTEM, prompt, schema: ExplainResultSchema, maxTokens: 600 });
}
