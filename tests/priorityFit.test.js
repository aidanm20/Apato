import { describe, expect, it } from 'vitest';
import { computePriorityFit, commuteFitScore, labelForDimension, monthlyAffordabilityScore } from '@/lib/priorityFit';

const properties = [
  { id: 'A', label: 'A', missing_fields: [], fact_states: {} },
  { id: 'B', label: 'B', missing_fields: [], fact_states: {} },
];

function context(overrides = {}) {
  return {
    costLineItemsByPropertyId: { A: [], B: [] },
    costSummaryByPropertyId: { A: { monthlyMax: 2500, moveInMax: 5000 }, B: { monthlyMax: 3000, moveInMax: 6000 } },
    commuteByPropertyId: { A: { durationMinutes: 40, mode: 'drive' }, B: { durationMinutes: 20, mode: 'drive' } },
    amenitiesByPropertyId: { A: {}, B: {} },
    amenityCategories: [],
    vibeFitsByPropertyId: {},
    ...overrides,
  };
}

describe('unified priority scoring', () => {
  it('uses one shared denominator and records each dimension impact', () => {
    const profile = {
      monthly_budget: 3200,
      commute_destination_address: 'Work',
      commute_mode: 'drive',
      structured_requirements: [{ id: 'comfortable_monthly_budget', desired_value: 2600 }],
      priorities: [{ dimension: 'monthly_affordability', weight: 5 }, { dimension: 'commute', weight: 1 }],
    };
    const scores = computePriorityFit(properties, profile, context());
    expect(scores.A.dims.monthly_affordability.weight).toBe(8);
    expect(scores.A.dims.commute).toMatchObject({ score: 60, weight: 1.6, included: true });
    expect(scores.B.dims.commute.score).toBeCloseTo(93.3, 1);
    expect(scores.A.dims.monthly_affordability.score).toBeCloseTo(95.2, 1);
    expect(scores.B.dims.monthly_affordability.score).toBeCloseTo(54, 1);
    expect(scores.A.base_score).toBeCloseTo(89.3, 1);
    expect(scores.B.base_score).toBeCloseTo(60.6, 1);
    expect(scores.A.overall_score).toBe(scores.A.base_score);
  });

  it('keeps conflicts ranked, applies -20/-30, and caps the applied total at -60', () => {
    const withFacts = properties.map((property) => ({
      ...property,
      fact_states: {
        air_conditioning: { status: 'confirmed_present', value: false },
        laundry: { status: 'confirmed_present', value: 'shared' },
        dishwasher: { status: 'confirmed_present', value: false },
      },
    }));
    const requirements = [
      { id: 'ac', field: 'air_conditioning', kind: 'dealbreaker', strength: 'firm', prohibited_values: [false], label: 'AC required', exceptions: [] },
      { id: 'l', field: 'laundry', kind: 'dealbreaker', strength: 'firm', prohibited_values: ['shared'], label: 'No shared laundry', exceptions: [] },
      { id: 'd', field: 'dishwasher', kind: 'requirement', strength: 'firm', desired_value: true, label: 'Dishwasher', exceptions: [] },
    ];
    const scores = computePriorityFit(withFacts, { structured_requirements: requirements }, context());
    expect(scores.A.requirement_status).toBe('conflicts');
    expect(scores.A.nominal_penalty).toBe(-80);
    expect(scores.A.applied_penalty).toBe(-60);
    expect(scores.A.overall_score).toBe(0);
    expect(scores.A.score_modifiers.filter((item) => item.status === 'conflicts')).toHaveLength(3);
  });

  it('counts a positive and legacy negative laundry answer once using the must-have', () => {
    const withSharedLaundry = properties.map((property) => ({
      ...property,
      fact_states: { laundry: { status: 'confirmed_present', value: 'shared' } },
    }));
    const scores = computePriorityFit(withSharedLaundry, {
      must_haves: ['In-unit laundry'],
      avoid_conditions: ['Shared laundry'],
    }, context());

    expect(scores.A.score_modifiers).toEqual([
      expect.objectContaining({
        requirement_id: 'home:field_laundry',
        type: 'firm',
        label: 'This listing has shared laundry, so it doesn’t meet your in-unit laundry must-have',
        evidence: 'This listing has shared laundry',
        // Shared laundry is a near miss on an in-unit must-have: 60% of -20.
        nominal_amount: -12,
        applied_amount: -12,
        status: 'conflicts',
      }),
    ]);
    expect(scores.A.nominal_penalty).toBe(-12);
    expect(scores.A.applied_penalty).toBe(-12);
  });

  it('keeps a legacy shared-laundry-only dealbreaker when there is no positive laundry answer', () => {
    const withSharedLaundry = properties.map((property) => ({
      ...property,
      fact_states: { laundry: { status: 'confirmed_present', value: 'shared' } },
    }));
    const scores = computePriorityFit(withSharedLaundry, {
      avoid_conditions: ['Shared laundry'],
    }, context());

    expect(scores.A.score_modifiers).toEqual([
      expect.objectContaining({
        type: 'dealbreaker',
        label: 'Only shared laundry is available, which conflicts with your shared laundry dealbreaker',
        nominal_amount: -30,
        applied_amount: -30,
      }),
    ]);
  });

  it('does not guess on an unknown firm requirement', () => {
    const scores = computePriorityFit(properties, {
      structured_requirements: [{ id: 'dishwasher', field: 'dishwasher', kind: 'requirement', strength: 'firm', desired_value: true, label: 'Dishwasher', exceptions: [] }],
    }, context());
    expect(scores.A.requirement_status).toBe('conditional');
    expect(scores.A.applied_penalty).toBe(0);
    expect(scores.A.score_modifiers[0]).toMatchObject({ status: 'unknown', nominal_amount: 0 });
  });

  it('does not flag a comfortably-under-budget listing only because utilities need confirmation', () => {
    const scores = computePriorityFit(properties, { monthly_budget: 4300 }, context({
      costLineItemsByPropertyId: {
        A: [{ category: 'monthly', label: 'Utilities', source: 'needs_confirmation' }],
        B: [{ category: 'monthly', label: 'Electricity', source: 'needs_confirmation' }],
      },
      costSummaryByPropertyId: { A: { monthlyMax: 2812 }, B: { monthlyMax: 2962 } },
    }));
    expect(scores.A.requirement_status).toBe('clear');
    expect(scores.B.requirement_status).toBe('clear');
    expect(scores.A.score_modifiers).toEqual([]);
    expect(scores.A.dims.monthly_affordability.included).toBe(true);
    expect(scores.B.dims.monthly_affordability.included).toBe(true);
  });

  it('lets Vibe importance change the base score and ranking while cuisine stays a bonus', () => {
    const shared = context({
      costSummaryByPropertyId: { A: { monthlyMax: 2700 }, B: { monthlyMax: 2500 } },
      vibeFitsByPropertyId: {
        A: { evidence: [{ id: 'a:grocery', category_key: 'grocery', label: 'Groceries', score: 100, role: 'primary', importance: 2 }, { id: 'a:food', category_key: 'food', label: 'Korean food', score: 100, role: 'bonus', importance: 0.5 }] },
        B: { evidence: [{ id: 'b:grocery', category_key: 'grocery', label: 'Groceries', score: 50, role: 'primary', importance: 2 }, { id: 'b:food', category_key: 'food', label: 'Korean food', score: 0, role: 'bonus', importance: 0.5 }] },
      },
    });
    const base = { monthly_budget: 4000, structured_requirements: [{ id: 'comfortable_monthly_budget', desired_value: 2500 }], lifestyle_preferences: { interests: ['cafes'] } };
    const low = computePriorityFit(properties, { ...base, priorities: [{ dimension: 'monthly_affordability', weight: 5 }, { dimension: 'day_to_day', weight: 1 }] }, shared);
    const high = computePriorityFit(properties, { ...base, priorities: [{ dimension: 'monthly_affordability', weight: 5 }, { dimension: 'day_to_day', weight: 5 }] }, shared);
    expect(low.B.base_score).toBeGreaterThan(low.A.base_score);
    expect(high.A.base_score).toBeGreaterThan(high.B.base_score);
    expect(high.A.dims.day_to_day.source.categories.map((item) => item.key)).toEqual(['grocery']);
  });

  it('excludes a normal dimension for all listings when one value is unreliable and omits Space by default', () => {
    const scores = computePriorityFit(properties, {
      monthly_budget: 3200,
      commute_destination_address: 'Work',
      commute_mode: 'drive',
    }, context({ commuteByPropertyId: { A: { durationMinutes: 20, mode: 'drive' }, B: {} } }));
    expect(scores.A.dims.commute.included).toBe(false);
    expect(scores.B.dims.commute.included).toBe(false);
    expect(scores.A.dims.commute.impact).toBe(0);
    expect(scores.A.dims.space).toBeUndefined();
  });

  it('counts a transit commute only once and keeps the merged dimension named Commute', () => {
    const scores = computePriorityFit(properties, {
      monthly_budget: 3200,
      commute_destination_address: 'Work',
      commute_mode: 'transit',
      priorities: [{ dimension: 'Transit commute', weight: 5 }],
    }, context({
      commuteByPropertyId: {
        A: { durationMinutes: 40, mode: 'transit_google' },
        B: { durationMinutes: 20, mode: 'transit_google' },
      },
      amenityCategories: [{ key: 'transit_station', type: 'transit_station', label: 'Transit', weight: 5, source: 'priority' }],
      amenitiesByPropertyId: {
        A: { transit_station: [{ lat: 40.1, lng: -73.9 }] },
        B: { transit_station: [{ lat: 40.2, lng: -73.8 }] },
      },
    }));

    expect(labelForDimension('commute', scores.A.dims)).toBe('Commute');
    expect(scores.A.dims.amenity_transit_station).toBeUndefined();
    expect(scores.B.dims.amenity_transit_station).toBeUndefined();
  });

  it('supports progressive monthly scoring and optional commute targets', () => {
    const profile = { monthly_budget: 3100, structured_requirements: [{ id: 'comfortable_monthly_budget', desired_value: 2800 }] };
    expect(monthlyAffordabilityScore({ monthlyMax: 2200 }, profile)).toBe(100);
    expect(monthlyAffordabilityScore({ monthlyMax: 2800 }, profile)).toBe(90);
    expect(monthlyAffordabilityScore({ monthlyMax: 2950 }, profile)).toBe(80);
    expect(monthlyAffordabilityScore({ monthlyMax: 3100 }, profile)).toBe(70);
    expect(monthlyAffordabilityScore({ monthlyMax: 3565 }, profile)).toBeCloseTo(25, 5);
    const target = { structured_requirements: [{ id: 'commute_target', desired_value: 30 }] };
    expect(commuteFitScore({ durationMinutes: 30 }, target)).toBe(90);
    expect(commuteFitScore({ durationMinutes: 40 }, target)).toBe(60);
    expect(commuteFitScore({ durationMinutes: 40 }, {})).toBe(60);
  });
});
