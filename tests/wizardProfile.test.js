import { describe, expect, it } from 'vitest';
import {
  answersFromLegacyWizardSummary,
  answersFromProfile,
  profileHasDecisionInputs,
  updatesFromWizardAnswers,
} from '@/lib/wizardProfile';

describe('wizard profile persistence', () => {
  it('normalizes an empty profile for a brand-new priority setup', () => {
    expect(() => answersFromProfile(null)).not.toThrow();
    expect(answersFromProfile(null)).toMatchObject({
      commute: { skip: false, importance: 3 },
      home_priorities: { ratings: {} },
    });
    expect(() => updatesFromWizardAnswers({ budget: { maximum: 3000, importance: 3 } }, null)).not.toThrow();
  });

  it('turns wizard answers directly into profile data without a chat transcript', () => {
    const updates = updatesFromWizardAnswers({
      budget: {
        amount: 2500,
        context: 'I can stretch a little if the commute is under 30 minutes.',
      },
      commute: '26 Broadway, New York City',
      must_haves: ['AC', 'In-unit laundry', 'Doorman / secure entry', 'Parking'],
      dealbreakers: ['Shared laundry only', 'No natural light'],
    });

    expect(updates).toMatchObject({
      monthly_budget: 2500,
      commute_destination_address: '26 Broadway, New York City',
      must_haves: ['AC', 'In-unit laundry', 'Doorman / secure entry', 'Parking'],
      avoid_conditions: ['Shared laundry only', 'No natural light'],
      needs_parking: true,
      free_text_notes: 'Monthly housing budget context: I can stretch a little if the commute is under 30 minutes.',
    });
    expect(updates.structured_requirements).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'monthly_budget', field: 'monthly_rent', desired_value: 2500 }),
      expect.objectContaining({ id: 'wizard_ac', field: 'air_conditioning', desired_value: true }),
      expect.objectContaining({ id: 'wizard_laundry', field: 'laundry', desired_value: 'in_unit' }),
    ]));
  });

  it('recognizes either legacy or structured profile inputs as enough to let Rae initialize', () => {
    expect(profileHasDecisionInputs({ must_haves: ['AC'] })).toBe(true);
    expect(profileHasDecisionInputs({ structured_requirements: [{ id: 'air_conditioning' }] })).toBe(true);
    expect(profileHasDecisionInputs({})).toBe(false);
  });

  it('stores coordinates from a selected commute suggestion', () => {
    const updates = updatesFromWizardAnswers({
      commute: {
        address: 'Grand Central Terminal, 89 E 42nd St, New York, NY 10017',
        lat: 40.7527,
        lng: -73.9772,
        mapboxId: 'example',
      },
    });

    expect(updates).toMatchObject({
      commute_destination_address: 'Grand Central Terminal, 89 E 42nd St, New York, NY 10017',
      commute_lat: 40.7527,
      commute_lng: -73.9772,
    });
  });

  it('clears stale coordinates when a legacy text destination changes', () => {
    const updates = updatesFromWizardAnswers(
      { commute: 'Times Square, New York' },
      { commute_destination_address: 'Grand Central', commute_lat: 40.7527, commute_lng: -73.9772 },
    );

    expect(updates).toMatchObject({ commute_lat: null, commute_lng: null });
  });

  it('stores direct pet, parking, and commute-mode answers', () => {
    const updates = updatesFromWizardAnswers({
      commute: {
        address: 'Grand Central, New York, NY', lat: 40.7533, lng: -73.9768, mode: 'transit',
      },
      pet: { id: 'dog', hasPet: true, notes: 'One 35 lb dog' },
      parking: { id: 'on_site_required', needsParking: true },
    });

    expect(updates).toMatchObject({
      commute_mode: 'transit',
      has_pet: true,
      pet_details: { type: 'dog', notes: 'One 35 lb dog' },
      needs_parking: true,
      parking_preferences: { type: 'on_site_required', max_monthly: null },
    });
  });

  it('stores the four-bucket home board and Vibe answers', () => {
    const updates = updatesFromWizardAnswers({
      home_priorities: {
        ratings: {
          'Walk-up': 'must_avoid',
          'Shared laundry': 'prefer_avoid',
          'Outdoor space': 'nice_to_have',
          'Air conditioning': 'must_have',
        },
      },
      lifestyle: {
        interests: ['live_music', 'parks'],
        cuisines: ['korean'],
        grocery_habit: 'walk_nearby',
        home_environment: 'peace_quiet',
      },
    });

    expect(updates.must_haves).toEqual(['Air conditioning']);
    expect(updates.avoid_conditions).toEqual(['Walk-up']);
    expect(updates.home_preferences.ratings).toMatchObject({
      'In-unit laundry': 'nice_to_have',
      'Outdoor space': 'nice_to_have',
    });
    expect(updates.lifestyle_preferences).toEqual({
      interests: ['live_music', 'parks'],
      cuisines: ['korean'],
      grocery_habit: 'walk_nearby',
      home_environment: 'peace_quiet',
    });
    expect(updates.priorities).toEqual(expect.arrayContaining([
      expect.objectContaining({ dimension: 'Groceries', source: 'lifestyle_wizard' }),
      expect.objectContaining({ dimension: 'Korean food', source: 'lifestyle_wizard' }),
    ]));
    expect(updates.structured_requirements).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'wizard_ac', desired_value: true }),
    ]));
  });

  it('does not erase practical needs when those optional wizard questions are skipped', () => {
    const updates = updatesFromWizardAnswers({}, {
      has_pet: true,
      needs_parking: true,
      parking_preferences: { type: 'street_ok' },
    });

    expect(updates.has_pet).toBeUndefined();
    expect(updates.needs_parking).toBeUndefined();
    expect(updates.parking_preferences).toBeUndefined();
  });

  it('restores saved profile data into all seven editable priority steps', () => {
    const answers = answersFromProfile({
      monthly_budget: 3200,
      free_text_notes: 'Monthly housing budget context: I can stretch for a short commute.',
      commute_destination_address: 'Grand Central Terminal, New York, NY',
      commute_lat: 40.7527,
      commute_lng: -73.9772,
      commute_mode: 'transit',
      has_pet: true,
      pet_details: { type: 'dog', notes: 'One 35 lb dog' },
      needs_parking: true,
      parking_preferences: { type: 'nearby_paid_ok', max_monthly: 250 },
      home_preferences: {
        ratings: {
          'Walk-up': 'must_avoid',
          'Outdoor space': 'nice_to_have',
        },
      },
      lifestyle_preferences: {
        interests: ['parks'],
        cuisines: ['japanese'],
        grocery_habit: 'walk_nearby',
        home_environment: 'little_life',
      },
    });

    expect(answers).toMatchObject({
      budget: { amount: 3200, context: 'I can stretch for a short commute.' },
      commute: { address: 'Grand Central Terminal, New York, NY', mode: 'transit' },
      pet: { id: 'dog', hasPet: true, notes: 'One 35 lb dog' },
      parking: { id: 'nearby_paid_ok', needsParking: true, maxMonthly: 250 },
      home_priorities: { ratings: { 'Walk-up': 'must_avoid', 'Outdoor space': 'nice_to_have' } },
      lifestyle: {
        interests: ['parks'],
        cuisines: ['japanese'],
        grocery_habit: 'walk_nearby',
        home_environment: 'little_life',
      },
    });
  });

  it('round-trips budget and commute importance without a commute-time target', () => {
    const answers = {
      budget: { maximum: 3100, comfortable: 2800, moveIn: 6000, importance: 5, moveInImportance: 2, context: '' },
      commute: {
        skip: false,
        address: 'Roosevelt Island, New York, NY',
        lat: 40.7614,
        lng: -73.9502,
        mode: 'transit',
        importance: 5,
      },
    };
    const updates = updatesFromWizardAnswers(answers, { priorities: [], structured_requirements: [] });
    expect(updates).toMatchObject({ monthly_budget: 3100, movein_budget: 6000, commute_mode: 'transit' });
    expect(updates.structured_requirements).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'comfortable_monthly_budget', strength: 'preference', desired_value: 2800 }),
    ]));
    expect(updates.structured_requirements.some((item) => item.id === 'commute_target')).toBe(false);
    expect(updates.priorities).toEqual(expect.arrayContaining([
      expect.objectContaining({ dimension: 'monthly_affordability', weight: 5 }),
      expect.objectContaining({ dimension: 'movein_affordability', weight: 2 }),
      expect.objectContaining({ dimension: 'commute', weight: 5 }),
    ]));

    const restored = answersFromProfile({ ...updates });
    expect(restored.budget).toMatchObject({ maximum: 3100, comfortable: 2800, moveIn: 6000, importance: 5, moveInImportance: 2 });
    expect(restored.commute).toMatchObject({ targetMinutes: null, importance: 5, skip: false });
  });

  it('replaces the saved Vibe weight instead of retaining a duplicate priority row', () => {
    const updates = updatesFromWizardAnswers({
      budget: { maximum: 3000, importance: 4 },
      lifestyle: { interests: ['parks'], importance: 4 },
    }, {
      priorities: [{ dimension: 'day_to_day', weight: 1, source: 'priority_setup' }],
      structured_requirements: [],
    });

    expect(updates.priorities.filter((priority) => priority.dimension === 'day_to_day')).toEqual([
      expect.objectContaining({ weight: 4, source: 'priority_setup' }),
    ]);
  });

  it('clears commute fields and target when commute is skipped', () => {
    const updates = updatesFromWizardAnswers({
      budget: { maximum: 3000 },
      commute: { skip: true },
    }, {
      commute_destination_address: 'Old destination',
      structured_requirements: [{
        id: 'commute_target', field: 'commute', kind: 'requirement', strength: 'preference', desired_value: 30,
        label: 'Preferred commute time', exceptions: [], source: 'profile', evidence_text: null,
      }],
      priorities: [{ dimension: 'commute', weight: 5 }],
    });
    expect(updates).toMatchObject({
      commute_destination_address: null,
      commute_lat: null,
      commute_lng: null,
      commute_mode: null,
    });
    expect(updates.structured_requirements.some((item) => item.id === 'commute_target')).toBe(false);
    expect(updates.structured_requirements).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'commute_skipped', desired_value: 'none' }),
    ]));
    expect(updates.priorities.some((item) => item.dimension === 'commute')).toBe(false);
    expect(answersFromProfile({ ...updates }).commute.skip).toBe(true);
  });

  it('round-trips all home preference buckets without the home_preferences column', () => {
    const updates = updatesFromWizardAnswers({
      budget: { maximum: 3000 },
      home_priorities: {
        ratings: {
          Dishwasher: 'must_have',
          'Outdoor space': 'nice_to_have',
          'Busy or noisy street': 'prefer_avoid',
          'Walk-up': 'must_avoid',
        },
      },
    }, { priorities: [] });
    const { home_preferences: ignored, ...legacyProfile } = updates;
    expect(ignored).toBeDefined();
    expect(answersFromProfile(legacyProfile).home_priorities.ratings).toEqual({
      Dishwasher: 'must_have',
      'Outdoor space': 'nice_to_have',
      'Loud inside the apartment': 'prefer_avoid',
      'Walk-up': 'must_avoid',
    });
  });

  it('round-trips a confirmed roommate split and Vibe note in existing profile fields', () => {
    const updates = updatesFromWizardAnswers({
      budget: { maximum: 3000 },
      household: { sharing: true, totalPeople: 2, splitMethod: 'equal' },
      day_to_day_note: 'I work late and share the apartment with a roommate.',
    }, { free_text_notes: 'Keep this existing note.', household: { adults: 1 } });
    expect(updates.household).toMatchObject({
      adults: 1,
      total_people: 2,
      roommates: 1,
      split_method: 'equal',
      user_share_percent: 50,
    });
    expect(updates.free_text_notes).toContain('Keep this existing note.');
    expect(updates.free_text_notes).toContain('Vibe note: I work late and share the apartment with a roommate.');
    expect(answersFromProfile({ ...updates })).toMatchObject({
      household: { sharing: true, totalPeople: 2, splitMethod: 'equal', userSharePercent: 50 },
      day_to_day_note: 'I work late and share the apartment with a roommate.',
    });
    expect(answersFromProfile({ free_text_notes: 'Day-to-day note: Legacy note.' }).day_to_day_note).toBe('Legacy note.');
  });

  it('recovers answers from a legacy synthetic wizard message', () => {
    expect(answersFromLegacyWizardSummary(
      'My max rent is Under $2,500. My commute destination is 26 Broadway, New York City. Must-haves: AC, In-unit laundry. Dealbreakers: Shared laundry only, No natural light.',
    )).toEqual({
      budget: 'Under $2,500',
      commute: '26 Broadway, New York City',
      must_haves: ['AC', 'In-unit laundry'],
      dealbreakers: ['Shared laundry only', 'No natural light'],
    });
  });
});
