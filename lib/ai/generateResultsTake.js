import { z } from 'zod';
import { askClaudeStructured } from '@/lib/anthropic';
import { RAE_RESULTS_TAKE_SYSTEM } from '@/lib/prompts';
import { buildDeterministicTake } from '@/lib/resultsInsights';

const TakeSentenceSchema = z.object({
  text: z.string().trim().min(1).max(260),
  evidence_ids: z.array(z.string().trim().min(1)).min(1).max(3),
}).strict();

export const ResultsTakeSchema = z.object({
  headline: z.string().trim().min(1).max(100),
  sentences: z.array(TakeSentenceSchema).min(1).max(2),
}).strict();

const FORBIDDEN_LANGUAGE = /methodology|relative strength|model confidence|confidence score|algorithm|weighted score/i;

function numericTokens(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return [String(value)];
  if (Array.isArray(value)) return value.flatMap(numericTokens);
  if (value && typeof value === 'object') return Object.values(value).flatMap(numericTokens);
  return String(value ?? '').match(/\d+(?:,\d{3})*(?:\.\d+)?/g)
    ?.map((token) => token.replaceAll(',', '')) ?? [];
}

export function validateResultsTake(value, insights) {
  const parsed = ResultsTakeSchema.parse(value);
  const evidenceById = new Map(insights.evidence.map((item) => [item.id, item]));
  const allCopy = [parsed.headline, ...parsed.sentences.map((sentence) => sentence.text)].join(' ');
  if (FORBIDDEN_LANGUAGE.test(allCopy)) throw new Error('Results take used internal language.');

  for (const sentence of parsed.sentences) {
    const cited = sentence.evidence_ids.map((id) => evidenceById.get(id));
    if (cited.some((item) => !item)) throw new Error('Results take cited invalid evidence.');
    const allowedNumbers = new Set(cited.flatMap((item) => numericTokens(item)));
    for (const token of numericTokens(sentence.text)) {
      if (!allowedNumbers.has(token)) throw new Error(`Results take introduced unsupported number ${token}.`);
    }
  }

  const headlineNumbers = numericTokens(parsed.headline);
  const allAllowedNumbers = new Set(insights.evidence.flatMap((item) => numericTokens(item)));
  if (headlineNumbers.some((token) => !allAllowedNumbers.has(token))) {
    throw new Error('Results take headline introduced an unsupported number.');
  }
  return { ...parsed, source: 'ai' };
}

function promptFor(insights) {
  return JSON.stringify({
    ranking: insights.ranking,
    allowed_evidence: insights.evidence,
    deterministic_headline_hint: insights.deterministicTake.headline,
  }, null, 2);
}

export async function generateResultsTake(insights, { generate = askClaudeStructured, timeoutMs = 9000 } = {}) {
  const fallback = insights.deterministicTake ?? buildDeterministicTake(insights);
  if (insights.isTopTie) return fallback;
  if (!process.env.ANTHROPIC_API_KEY && generate === askClaudeStructured) return fallback;

  try {
    let timeout;
    const generated = await Promise.race([
      Promise.resolve(generate({
        system: RAE_RESULTS_TAKE_SYSTEM,
        prompt: promptFor(insights),
        schema: ResultsTakeSchema,
        maxTokens: 450,
      })),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Results take timed out.')), timeoutMs);
      }),
    ]).finally(() => clearTimeout(timeout));
    return validateResultsTake(generated, insights);
  } catch (error) {
    console.warn('Falling back to deterministic results take:', error.message);
    return fallback;
  }
}
