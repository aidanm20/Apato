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
    expect(questions).toContain('When tested inside the main rooms, is cell reception reliable enough?');
  });

  it('turns confirmed negative facts into conflicts instead of verification questions', () => {
    const property = {
      fact_states: {
        air_conditioning: { status: 'confirmed_absent', value: false, source: 'listing' },
      },
    };
    const checks = selectedRequirementChecks(property, { avoid_conditions: ['No A/C'] });

    expect(checks).toEqual([
      expect.objectContaining({ status: 'conflicts', message: 'Air conditioning is not available' }),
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
});
