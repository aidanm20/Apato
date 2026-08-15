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
    const property = {
      missing_fields: [],
      utilities_included: {
        heat: true,
        hot_water: true,
        electricity: true,
        gas: true,
        water: true,
        internet: true,
      },
    };
    expect(evaluateMustHaves({ ...property, rent: 3500 }, { monthly_budget: 3200 }).status).toBe('ok');
    expect(evaluateMustHaves({ ...property, rent: 3550 }, { monthly_budget: 3200 }).status).toBe('fail');
  });

  it('includes recurring utilities in the monthly housing budget check', () => {
    const result = evaluateMustHaves({
      rent: 3000,
      missing_fields: [],
      utilities_included: {
        heat: false,
        hot_water: false,
        electricity: false,
        gas: false,
        water: false,
        internet: false,
      },
    }, { monthly_budget: 3000 });

    expect(result.status).toBe('fail');
    expect(result.fails[0]).toMatch(/total monthly housing cost/i);
  });

  it('marks selected listing requirements as unconfirmed instead of claiming they are met', () => {
    const result = evaluateMustHaves(
      { missing_fields: [] },
      { must_haves: ['Dishwasher', 'Natural light / big windows'] },
    );

    expect(result.status).toBe('warning');
    expect(result.warnings).toContain('Dishwasher is not confirmed');
    expect(result.warnings).toContain('Natural light needs an in-person check');
  });

  it('fails a confirmed requirement conflict', () => {
    const result = evaluateMustHaves(
      {
        missing_fields: [],
        fact_states: { dishwasher: { status: 'confirmed_absent', value: false, source: 'listing' } },
      },
      { must_haves: ['Dishwasher'] },
    );

    expect(result.status).toBe('fail');
    expect(result.fails).toContain('Dishwasher is not available');
  });
});
