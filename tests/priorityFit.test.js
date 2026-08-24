import { describe, expect, it } from 'vitest';
import { commuteFitScore, computePriorityFit, monthlyAffordabilityScore } from '@/lib/priorityFit';

function contextFor(properties) {
  return {
    costLineItemsByPropertyId: Object.fromEntries(properties.map((p) => [p.id, []])),
    costSummaryByPropertyId: {
      A: { monthlyMin: 2762, monthlyMax: 2770, moveInMin: 2750, moveInMax: 2750 },
      B: { monthlyMin: 3012, monthlyMax: 3020, moveInMin: 3000, moveInMax: 3000 },
    },
    commuteByPropertyId: {
      A: { durationMinutes: 34 },
      B: { durationMinutes: 18 },
    },
    amenitiesByPropertyId: { A: {}, B: {} },
    amenityCategories: [],
  };
}

describe('priorityFit characterization', () => {
  const properties = [
    { id: 'A', rent: 2750, sqft: 600, missing_fields: [] },
    { id: 'B', rent: 3000, sqft: 600, missing_fields: [] },
  ];

  it('scores both properties at full monthly affordability when both totals fit the budget', () => {
    const scores = computePriorityFit(properties, { monthly_budget: 3200, priorities: [] }, contextFor(properties));

    expect(scores.A.dims.monthly_affordability.score).toBe(100);
    expect(scores.B.dims.monthly_affordability.score).toBe(100);
  });

  it('uses the saved dimension weights and deterministic commute formula', () => {
    const scores = computePriorityFit(properties, {
      monthly_budget: 3200,
      priorities: [
        { dimension: 'monthly_affordability', weight: 5 },
        { dimension: 'commute', weight: 2 },
      ],
    }, contextFor(properties));

    expect(scores.A.dims.monthly_affordability.weight).toBe(8);
    expect(scores.A.dims.commute).toEqual({ score: 32, weight: 3.2 });
    expect(scores.B.dims.commute).toEqual({ score: 64, weight: 3.2 });
    expect(scores.B.overall_score).toBeGreaterThan(scores.A.overall_score);
  });

  it('keeps unknown pet and parking information at the current neutral scores', () => {
    const scores = computePriorityFit(properties, {
      has_pet: true,
      needs_parking: true,
      priorities: [],
    }, contextFor(properties));

    expect(scores.A.dims.pet_fit.score).toBe(50);
    expect(scores.A.dims.parking_fit.score).toBe(50);
  });

  it('uses a bounded pairwise adjustment without overwriting saved weights', () => {
    const profile = {
      monthly_budget: 3200,
      priorities: [
        { dimension: 'monthly_affordability', weight: 3 },
        { dimension: 'commute', weight: 3 },
      ],
      pairwise_preferences: [{
        id: 'monthly_rent_vs_commute', left: 'monthly_rent', right: 'commute', preferred: 'commute',
        tolerance: null, source: 'chip', evidence_text: 'Shorter commute',
      }],
    };
    const scores = computePriorityFit(properties, profile, contextFor(properties));

    expect(scores.A.dims.monthly_affordability.weight).toBeCloseTo(4);
    expect(scores.A.dims.commute.weight).toBeCloseTo(5.6);
    expect(profile.priorities).toEqual([
      { dimension: 'monthly_affordability', weight: 3 },
      { dimension: 'commute', weight: 3 },
    ]);
  });

  it('keeps lifestyle evidence separate from the main fit score', () => {
    const baseContext = contextFor(properties);
    const baseline = computePriorityFit(properties, { monthly_budget: 3200, priorities: [] }, baseContext);
    const lifestyleContext = {
      ...baseContext,
      amenityCategories: [{
        key: 'daily_grocery',
        type: 'supermarket',
        label: 'Groceries',
        weight: 4,
        contributes_to_overall: false,
      }],
      amenitiesByPropertyId: {
        A: { daily_grocery: [] },
        B: { daily_grocery: [{ lat: 40.75, lng: -73.98 }] },
      },
    };
    const withLifestyle = computePriorityFit(properties, { monthly_budget: 3200, priorities: [] }, lifestyleContext);

    expect(withLifestyle.A.overall_score).toBe(baseline.A.overall_score);
    expect(withLifestyle.B.overall_score).toBe(baseline.B.overall_score);
    expect(withLifestyle.A.dims.amenity_daily_grocery).toMatchObject({
      contributes_to_overall: false,
      weight: 4,
    });
  });

  it('uses comfortable-to-maximum progressive monthly scoring', () => {
    const profile = {
      monthly_budget: 3100,
      structured_requirements: [{ id: 'comfortable_monthly_budget', desired_value: 2800 }],
    };
    expect(monthlyAffordabilityScore({ monthlyMax: 2800 }, profile)).toBe(100);
    expect(monthlyAffordabilityScore({ monthlyMax: 2950 }, profile)).toBe(85);
    expect(monthlyAffordabilityScore({ monthlyMax: 3100 }, profile)).toBe(70);
    expect(monthlyAffordabilityScore({ monthlyMax: 3565 }, profile)).toBe(0);
  });

  it('uses an optional commute target and excludes an unknown move-in budget', () => {
    expect(commuteFitScore({ durationMinutes: 25 }, {
      structured_requirements: [{ id: 'commute_target', desired_value: 30 }],
    })).toBe(100);
    expect(commuteFitScore({ durationMinutes: 40 }, {
      structured_requirements: [{ id: 'commute_target', desired_value: 30 }],
    })).toBe(80);
    const scores = computePriorityFit(properties, { monthly_budget: 3200 }, contextFor(properties));
    expect(scores.A.dims.movein_affordability).toBeUndefined();
  });
});
