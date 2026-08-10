import { describe, expect, it } from 'vitest';
import { evaluateMustHaves } from '@/lib/mustHaves';

describe('must-have characterization', () => {
  it('warns rather than fails when a required pet policy is unknown', () => {
    expect(evaluateMustHaves({ missing_fields: [] }, { has_pet: true })).toEqual({
      status: 'warning',
      fails: [],
      warnings: ['Pet policy not specified'],
    });
  });

  it('fails when pets are confirmed not allowed', () => {
    const result = evaluateMustHaves({ pet_policy: 'No pets allowed', missing_fields: [] }, { has_pet: true });

    expect(result.status).toBe('fail');
    expect(result.fails).toContain('Pets not allowed');
  });

  it('uses the current ten-percent tolerance for a monthly budget failure', () => {
    expect(evaluateMustHaves({ rent: 3500, missing_fields: [] }, { monthly_budget: 3200 }).status).toBe('ok');
    expect(evaluateMustHaves({ rent: 3550, missing_fields: [] }, { monthly_budget: 3200 }).status).toBe('fail');
  });
});
