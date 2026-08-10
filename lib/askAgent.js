import { askClaude } from '@/lib/anthropic';
import { ASK_AGENT_SYSTEM as SYSTEM } from '@/lib/prompts';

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
  const prompt = `Comparison data:\n${context}\n\nUser's question: "${userMessage}"`;
  return askClaude({ system: SYSTEM, prompt, maxTokens: 500 });
}
