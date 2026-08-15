import { z } from 'zod';
import { askClaudeStructured } from '@/lib/anthropic';
import { RAE_VIBE_FIT_SYSTEM } from '@/lib/prompts';
import { createVibeFit } from '@/lib/vibeFit';

const VibeFitCopySchema = z.object({
  summary: z.string().trim().min(1).max(420),
  evidence_ids: z.array(z.string()).min(1).max(3),
}).strict();

async function generateOne(property, propertyLabel, profile, amenitiesByCategory) {
  const base = createVibeFit({ property, propertyLabel, profile, amenitiesByCategory });
  const usableEvidence = base.evidence.filter((item) => item.score != null);
  if (!usableEvidence.length) return base;

  try {
    const generated = await askClaudeStructured({
      system: RAE_VIBE_FIT_SYSTEM,
      prompt: `Renter lifestyle:\n${JSON.stringify(base.lifestyle, null, 2)}\n\nProperty: ${propertyLabel}\nVerified nearby-place evidence:\n${JSON.stringify(usableEvidence, null, 2)}\n\nReturn { "summary": "1–2 sentences", "evidence_ids": ["only supplied evidence ids"] }.`,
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
  const entries = await Promise.all(properties.map(async (property, index) => {
    const propertyLabel = property.label ?? String.fromCharCode(65 + index);
    const vibe = await generateOne(property, propertyLabel, profile, amenitiesByPropertyId[property.id] ?? {});
    return [property.id, vibe];
  }));
  return Object.fromEntries(entries);
}
