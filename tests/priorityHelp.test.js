import { describe, expect, it } from 'vitest';
import { buildBudgetDecisionContext, generatePriorityHelp, validatePriorityHelp } from '@/lib/ai/priorityHelp';

const grounding = { listings: [{ label: 'A', listed_rent: 2800, monthly_known_range: [2812, 3200] }] };

describe('priority help', () => {
  it('accepts grounded typed suggestions', () => {
    const result = validatePriorityHelp({
      reply: 'Use $2,800 as comfortable and $3,200 as your maximum.',
      suggestion: { section: 'budget', label: 'Use these amounts', patch: { comfortable: 2800, maximum: 3200 } },
    }, { section: 'budget', draft: {}, grounding });
    expect(result.suggestion.patch.maximum).toBe(3200);
  });

  it('removes invalid option suggestions and rejects invented numbers', () => {
    const invalidOption = validatePriorityHelp({
      reply: 'Keep the true must-haves firm.',
      suggestion: { section: 'must_haves', label: 'Use this', patch: { ratings: { Pool: 'must_have' } } },
    }, { section: 'must_haves', draft: {}, grounding });
    expect(invalidOption.suggestion).toBeNull();
    expect(() => validatePriorityHelp({
      reply: 'Set the maximum to $4,000.', suggestion: null,
    }, { section: 'budget', draft: {}, grounding })).toThrow(/unsupported number/);
  });

  it('falls back without mutating the draft when generation fails', async () => {
    const draft = { budget: { maximum: 3000 } };
    const result = await generatePriorityHelp({ section: 'budget', draft, thread: [], grounding }, {
      generate: async () => { throw new Error('offline'); },
    });
    expect(result.suggestion).toBeNull();
    expect(draft).toEqual({ budget: { maximum: 3000 } });
  });

  it('turns monthly income into a concrete budget decision when AI is unavailable', async () => {
    const thread = [{ role: 'user', content: 'My monthly income is $7,000, but I can stretch for a convenient commute.' }];
    expect(buildBudgetDecisionContext(thread, grounding)).toMatchObject({
      monthly_income: 7000,
      comfortable: 2100,
      maximum: 2450,
      basis: 'unspecified',
    });
    const result = await generatePriorityHelp({ section: 'budget', draft: {}, thread, grounding }, {
      generate: async () => { throw new Error('offline'); },
    });
    expect(result.reply).toContain('$2,100');
    expect(result.reply).toContain('A: $2,812');
    expect(result.suggestion).toMatchObject({
      section: 'budget',
      patch: { comfortable: 2100, maximum: 2450 },
    });
  });

  it('asks for the income period instead of guessing', () => {
    expect(buildBudgetDecisionContext([{ role: 'user', content: 'My income is $7,000.' }], grounding)).toEqual({
      stated_income: 7000,
      period: 'unspecified',
      basis: 'unspecified',
    });
  });

  it('turns an explicit roommate statement into a confirmable equal-split suggestion', async () => {
    const result = await generatePriorityHelp({
      section: 'day_to_day',
      draft: {},
      thread: [{ role: 'user', content: 'I am sharing the apartment with one roommate.' }],
      grounding,
    }, { generate: async () => { throw new Error('offline'); } });
    expect(result.reply).toContain('split evenly between 2 people');
    expect(result.suggestion).toMatchObject({
      section: 'day_to_day',
      patch: { household: { sharing: true, totalPeople: 2, splitMethod: 'equal' } },
    });
  });
});
