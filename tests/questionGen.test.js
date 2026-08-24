import { beforeEach, describe, expect, it, vi } from 'vitest';

const { askClaudeJSON } = vi.hoisted(() => ({ askClaudeJSON: vi.fn() }));
vi.mock('@/lib/anthropic', () => ({ askClaudeJSON }));

import { generateQuestions } from '@/lib/questionGen';

describe('question generation', () => {
  beforeEach(() => {
    askClaudeJSON.mockReset();
    askClaudeJSON.mockRejectedValue(new Error('offline'));
  });

  it('asks about an unknown preference fact only when it is firm', async () => {
    const property = { missing_fields: ['air_conditioning'], fact_states: {} };
    await expect(generateQuestions(property, [], {
      home_preferences: { ratings: { 'Air conditioning': 'nice_to_have' } },
    })).resolves.toEqual([]);
    await expect(generateQuestions(property, [], {
      must_haves: ['Air conditioning'],
    })).resolves.toEqual(['Does this specific unit have air conditioning?']);
    expect(askClaudeJSON).not.toHaveBeenCalled();
  });

  it('always creates a direct move-in question for an unresolved deposit', async () => {
    const questions = await generateQuestions({ missing_fields: [], fact_states: {} }, [
      { label: 'Security deposit', source: 'needs_confirmation' },
    ]);
    expect(questions).toContain('What is the security deposit amount, and when is it refundable?');
  });

  it('keeps only one generated question per recognized topic', async () => {
    askClaudeJSON.mockResolvedValue({
      questions: [
        'What is the broker fee, and how is it charged?',
        'Is there a broker fee, and is it a percentage?',
      ],
    });
    const questions = await generateQuestions({ missing_fields: ['broker_fee'], fact_states: {} }, [
      { label: 'Broker fee', source: 'needs_confirmation' },
    ]);
    expect(questions.filter((question) => /broker fee/i.test(question))).toHaveLength(1);
  });
});
