import { describe, expect, it } from 'vitest';
import { resetPriorityReviewState, validatePriorityAnswers } from '@/lib/prioritySetup';

describe('priority setup service', () => {
  it('requires only a valid maximum monthly cost', () => {
    expect(() => validatePriorityAnswers({ budget: { maximum: 3000 } })).not.toThrow();
    expect(() => validatePriorityAnswers({ budget: { maximum: null } })).toThrow('Maximum monthly cost is required.');
    expect(() => validatePriorityAnswers({ budget: { maximum: 3000, comfortable: 3100 } })).toThrow('cannot be higher');
  });

  it('clears stale review decisions and generated copy after a draft changes', () => {
    const next = resetPriorityReviewState({
      stage: 'results',
      force_results: true,
      results_take: { headline: 'Old take' },
      current_question: { question_id: 'old' },
      answered_intervention_ids: ['old'],
      questions_asked: ['old'],
    });

    expect(next).toMatchObject({
      stage: 'analysis',
      force_results: false,
      current_question: null,
      answered_intervention_ids: [],
      questions_asked: [],
      remaining_question_limit: 1,
    });
    expect(next.results_take).toBeUndefined();
  });
});
