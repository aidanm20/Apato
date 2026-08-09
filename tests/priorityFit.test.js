import { describe, expect, it } from 'vitest';
import { computePriorityFit } from '@/lib/priorityFit';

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

    expect(scores.A.dims.monthly_affordability.weight).toBe(5);
    expect(scores.A.dims.commute).toEqual({ score: 32, weight: 2 });
    expect(scores.B.dims.commute).toEqual({ score: 64, weight: 2 });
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

    expect(scores.A.dims.monthly_affordability.weight).toBe(2.5);
    expect(scores.A.dims.commute.weight).toBe(3.5);
    expect(profile.priorities).toEqual([
      { dimension: 'monthly_affordability', weight: 3 },
      { dimension: 'commute', weight: 3 },
    ]);
  });
});
