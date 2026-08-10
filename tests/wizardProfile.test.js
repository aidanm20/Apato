import { describe, expect, it } from 'vitest';
import {
  answersFromLegacyWizardSummary,
  profileHasDecisionInputs,
  updatesFromWizardAnswers,
} from '@/lib/wizardProfile';

describe('wizard profile persistence', () => {
  it('turns wizard answers directly into profile data without a chat transcript', () => {
    const updates = updatesFromWizardAnswers({
      budget: 'Under $2,500',
      commute: '26 Broadway, New York City',
      must_haves: ['Elevator', 'In-unit laundry', 'Doorman / secure entry'],
      dealbreakers: ['Shared laundry only', 'No natural light'],
    });

    expect(updates).toMatchObject({
      monthly_budget: 2500,
      commute_destination_address: '26 Broadway, New York City',
      must_haves: ['Elevator', 'In-unit laundry', 'Doorman / secure entry'],
      avoid_conditions: ['Shared laundry only', 'No natural light'],
    });
    expect(updates.structured_requirements).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'wizard_elevator', field: 'elevator', desired_value: true }),
      expect.objectContaining({ id: 'wizard_laundry', field: 'laundry', desired_value: 'in_unit' }),
    ]));
  });

  it('recognizes either legacy or structured profile inputs as enough to let Rae initialize', () => {
    expect(profileHasDecisionInputs({ must_haves: ['Elevator'] })).toBe(true);
    expect(profileHasDecisionInputs({ structured_requirements: [{ id: 'elevator' }] })).toBe(true);
    expect(profileHasDecisionInputs({})).toBe(false);
  });

  it('recovers answers from a legacy synthetic wizard message', () => {
    expect(answersFromLegacyWizardSummary(
      'My max rent is Under $2,500. My commute destination is 26 Broadway, New York City. Must-haves: Elevator, In-unit laundry. Dealbreakers: Shared laundry only, No natural light.',
    )).toEqual({
      budget: 'Under $2,500',
      commute: '26 Broadway, New York City',
      must_haves: ['Elevator', 'In-unit laundry'],
      dealbreakers: ['Shared laundry only', 'No natural light'],
    });
  });
});
