import { describe, expect, it } from 'vitest';
import {
  selectedRequirementChecks,
  verificationQuestionsForProfile,
} from '@/lib/requirementVerification';

describe('requirement verification', () => {
  it('only asks about selected requirements that are still unknown', () => {
    const property = {
      fact_states: {
        central_ac: { status: 'confirmed_present', value: true, source: 'listing' },
      },
    };
    const questions = verificationQuestionsForProfile(property, {
      must_haves: ['Central A/C', 'Dishwasher'],
      avoid_conditions: ['Poor cell reception'],
    });

    expect(questions).not.toContain('Does this specific unit have central air conditioning?');
    expect(questions).toContain('Does this specific unit include a dishwasher?');
    expect(questions).toContain('Is cell reception reliable inside the main rooms?');
  });

  it('turns confirmed negative facts into conflicts instead of verification questions', () => {
    const property = {
      fact_states: {
        air_conditioning: { status: 'confirmed_absent', value: false, source: 'listing' },
      },
    };
    const checks = selectedRequirementChecks(property, { avoid_conditions: ['No A/C'] });

    expect(checks).toEqual([
      expect.objectContaining({ field: 'air_conditioning', status: 'conflicts', message: 'Air conditioning is not available' }),
    ]);
    expect(verificationQuestionsForProfile(property, { avoid_conditions: ['No A/C'] })).toEqual([]);
  });

  it('adds targeted pet and parking questions when listing policies are missing', () => {
    const questions = verificationQuestionsForProfile({}, {
      has_pet: true,
      pet_details: { type: 'dog', notes: '35 lb' },
      needs_parking: true,
      parking_preferences: { type: 'on_site_required' },
    });

    expect(questions.some((question) => /on-site parking/i.test(question))).toBe(true);
    expect(questions.some((question) => /35 lb/i.test(question))).toBe(true);
  });

  it('treats the renamed noise dealbreaker as an indoor fact that needs direct confirmation', () => {
    const estimatedProperty = {
      fact_states: {
        quiet_enough: { status: 'estimated', value: false, source: 'neighborhood_context' },
      },
    };
    const profile = { avoid_conditions: ['Loud inside the apartment'] };

    expect(selectedRequirementChecks(estimatedProperty, profile)).toEqual([
      expect.objectContaining({
        label: 'Loud inside the apartment',
        status: 'unknown',
      }),
    ]);
    expect(verificationQuestionsForProfile(estimatedProperty, profile)).toContain(
      'Is street or building noise noticeable inside with the windows closed?',
    );
  });

  it('keeps legacy noisy-street answers working under the indoor-noise rule', () => {
    const property = {
      fact_states: {
        quiet_enough: { status: 'confirmed_absent', value: false, source: 'user' },
      },
    };

    expect(selectedRequirementChecks(property, { avoid_conditions: ['Busy or noisy street'] })).toEqual([
      expect.objectContaining({ status: 'conflicts', message: 'Street or building noise is a concern' }),
    ]);
  });

  it('does not check the inverse shared-laundry answer when in-unit laundry is already required', () => {
    const property = {
      fact_states: {
        laundry: { status: 'confirmed_present', value: 'shared', source: 'listing' },
      },
    };

    expect(selectedRequirementChecks(property, {
      must_haves: ['In-unit laundry'],
      avoid_conditions: ['Shared laundry'],
    })).toEqual([
      expect.objectContaining({
        label: 'In-unit laundry',
        kind: 'must_have',
        message: 'This listing has shared laundry',
        status: 'conflicts',
      }),
    ]);
  });

  it('treats a walk-up dealbreaker as a direct elevator fact', () => {
    expect(selectedRequirementChecks({ fact_states: {} }, {
      avoid_conditions: ['Walk-up'],
    })).toEqual([
      expect.objectContaining({
        field: 'elevator',
        label: 'Walk-up',
        question: 'Does this building have an elevator?',
        status: 'unknown',
      }),
    ]);
  });
});
