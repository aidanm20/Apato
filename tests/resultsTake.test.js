import { describe, expect, it } from 'vitest';
import { generateResultsTake, validateResultsTake } from '@/lib/ai/generateResultsTake';

const insights = {
  ranking: [{ propertyId: 'a', label: 'A', score: 74 }, { propertyId: 'b', label: 'B', score: 73 }],
  properties: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
  matchups: [],
  evidence: [
    { id: 'overall:ranking', value: [{ label: 'A', score: 74 }, { label: 'B', score: 73 }] },
    { id: 'matchup:monthly', winner: 'A', delta: 150, values: { a: '$2,812+', b: '$2,962+' } },
  ],
  deterministicTake: {
    headline: 'A has a slight edge.',
    sentences: [{ text: 'A costs at least $150 less per month.', evidence_ids: ['matchup:monthly'] }],
    source: 'deterministic',
  },
};

describe('results take grounding', () => {
  it('accepts valid cited copy', () => {
    expect(validateResultsTake({
      headline: 'A has a slight edge.',
      sentences: [{ text: 'A costs $150 less per month.', evidence_ids: ['matchup:monthly'] }],
    }, insights).source).toBe('ai');
  });

  it('rejects invalid evidence and invented numbers', () => {
    expect(() => validateResultsTake({
      headline: 'A has the edge.',
      sentences: [{ text: 'A saves $200.', evidence_ids: ['matchup:monthly'] }],
    }, insights)).toThrow(/unsupported number/);
    expect(() => validateResultsTake({
      headline: 'A has the edge.',
      sentences: [{ text: 'A is cheaper.', evidence_ids: ['made-up'] }],
    }, insights)).toThrow(/invalid evidence/);
  });

  it('falls back after a generation failure', async () => {
    const result = await generateResultsTake(insights, {
      generate: async () => { throw new Error('offline'); },
    });
    expect(result).toEqual(insights.deterministicTake);
  });

  it('falls back on internal language and timeout', async () => {
    const internal = await generateResultsTake(insights, {
      generate: async () => ({
        headline: 'A has the edge.',
        sentences: [{ text: 'The weighted score gives A relative strength.', evidence_ids: ['overall:ranking'] }],
      }),
    });
    expect(internal.source).toBe('deterministic');

    const timedOut = await generateResultsTake(insights, {
      generate: () => new Promise(() => {}),
      timeoutMs: 1,
    });
    expect(timedOut.source).toBe('deterministic');
  });
});
