import { z } from 'zod';
import { askClaudeStructured } from '@/lib/anthropic';
import { RAE_VIBE_FIT_SYSTEM } from '@/lib/prompts';
import { createVibeFit } from '@/lib/vibeFit';

const VibeFitCopySchema = z.object({
  summary: z.string().trim().min(1).max(420),
  evidence_ids: z.array(z.string()).min(1).max(3),
}).strict();

async function generateOne(property, propertyLabel, profile, base, meaningfulKeys) {
  const usableEvidence = base.evidence
    .filter((item) => item.score != null)
    .filter((item) => meaningfulKeys.has(item.category_key) || item.importance >= 4);
  if (!usableEvidence.length) return base;

  try {
    const generated = await askClaudeStructured({
      system: RAE_VIBE_FIT_SYSTEM,
      prompt: `Renter lifestyle:\n${JSON.stringify(base.lifestyle, null, 2)}\n\nProperty: ${propertyLabel}\nVerified evidence that differs meaningfully across the compared options:\n${JSON.stringify(usableEvidence, null, 2)}\n\nReturn { "summary": "1–2 sentences", "evidence_ids": ["only supplied evidence ids"] }.`,
      schema: VibeFitCopySchema,
      maxTokens: 260,
    });
    const allowedIds = new Set(usableEvidence.map((item) => item.id));
    if (generated.evidence_ids.some((id) => !allowedIds.has(id))) {
      throw new Error('Vibe Fit copy cited unsupported evidence.');
    }
    return { ...base, summary: generated.summary, evidence_ids: generated.evidence_ids, source: 'ai' };
  } catch (error) {
    console.error(`Could not generate Vibe Fit copy for ${property.id}:`, error);
    return base;
  }
}

export async function generateVibeFits(properties, profile, amenitiesByPropertyId) {
  const bases = properties.map((property, index) => {
    const propertyLabel = property.label ?? String.fromCharCode(65 + index);
    return createVibeFit({
      property,
      propertyLabel,
      profile,
      amenitiesByCategory: amenitiesByPropertyId[property.id] ?? {},
    });
  });
  const scoresByKey = new Map();
  for (const base of bases) {
    for (const item of base.evidence) {
      if (item.score == null) continue;
      const scores = scoresByKey.get(item.category_key) ?? [];
      scores.push(item.score);
      scoresByKey.set(item.category_key, scores);
    }
  }
  const meaningfulKeys = new Set([...scoresByKey.entries()]
    .filter(([, scores]) => properties.length === 1 || (scores.length > 1 && Math.max(...scores) - Math.min(...scores) >= 15))
    .map(([key]) => key));
  const entries = await Promise.all(properties.map(async (property, index) => {
    const propertyLabel = property.label ?? String.fromCharCode(65 + index);
    const vibe = await generateOne(property, propertyLabel, profile, bases[index], meaningfulKeys);
    return [property.id, vibe];
  }));
  return Object.fromEntries(entries);
}
