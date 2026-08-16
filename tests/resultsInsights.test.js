import { describe, expect, it } from 'vitest';
import { buildResultsInsights, resultsVersion } from '@/lib/resultsInsights';

function base(overrides = {}) {
  const properties = [
    { id: 'A', label: 'A', sqft: 700 },
    { id: 'B', label: 'B', sqft: 650 },
  ];
  return {
    properties,
    profile: { commute_mode: 'drive' },
    scoresByPropertyId: {
      A: { overall_score: 74, computed_at: '2026-01-01T00:00:00Z', dimension_scores: { monthly_affordability: { score: 90, weight: 5 }, commute: { score: 38, weight: 3 } } },
      B: { overall_score: 73, computed_at: '2026-01-02T00:00:00Z', dimension_scores: { monthly_affordability: { score: 75, weight: 5 }, commute: { score: 64, weight: 3 } } },
    },
    costSummaryByPropertyId: {
      A: { monthlyMin: 2812, monthlyMax: 2820, moveInMin: 5600, moveInMax: 5600 },
      B: { monthlyMin: 2962, monthlyMax: 2970, moveInMin: 5900, moveInMax: 5900 },
    },
    costLineItemsByPropertyId: {
      A: [{ category: 'monthly', label: 'Utilities', source: 'needs_confirmation' }],
      B: [{ category: 'monthly', label: 'Utilities', source: 'needs_confirmation' }],
    },
    commuteByPropertyId: {
      A: { duration_minutes: 31, mode: 'drive' },
      B: { duration_minutes: 18, mode: 'drive' },
    },
    ...overrides,
  };
}

describe('results insights', () => {
  it('turns cost and commute into grounded winners and a trade-off', () => {
    const result = buildResultsInsights(base());
    expect(result.ranking.map((item) => item.propertyId)).toEqual(['A', 'B']);
    expect(result.matchups.find((item) => item.id === 'monthly')).toMatchObject({ status: 'winner', winnerIds: ['A'], delta: 150 });
    expect(result.matchups.find((item) => item.id === 'commute')).toMatchObject({ status: 'winner', winnerIds: ['B'], delta: 13 });
    expect(result.tradeoff).toMatchObject({ cheaperPropertyId: 'A', commutePropertyId: 'B' });
    expect(result.deterministicTake.headline).toBe('A has a slight edge.');
  });

  it('uses explicit thresholds for ties and never turns missing values into ties', () => {
    const input = base({
      costSummaryByPropertyId: {
        A: { monthlyMin: 2812, monthlyMax: 2812, moveInMin: 5600, moveInMax: 5600 },
        B: { monthlyMin: 2830, monthlyMax: 2830, moveInMin: 5660, moveInMax: 5660 },
      },
      commuteByPropertyId: { A: {}, B: {} },
    });
    const result = buildResultsInsights(input);
    expect(result.matchups.find((item) => item.id === 'monthly').status).toBe('tie');
    expect(result.matchups.find((item) => item.id === 'movein').status).toBe('tie');
    expect(result.matchups.find((item) => item.id === 'commute').status).toBe('unknown');
  });

  it('compares all three properties', () => {
    const input = base();
    input.properties.push({ id: 'C', label: 'C', sqft: 900 });
    input.scoresByPropertyId.C = { overall_score: 68, dimension_scores: { monthly_affordability: { score: 60, weight: 5 }, commute: { score: 50, weight: 3 } } };
    input.costSummaryByPropertyId.C = { monthlyMin: 3100, monthlyMax: 3100, moveInMin: 5200, moveInMax: 5200 };
    input.costLineItemsByPropertyId.C = [];
    input.commuteByPropertyId.C = { duration_minutes: 25, mode: 'drive' };
    const result = buildResultsInsights(input);
    expect(result.matchups.find((item) => item.id === 'space').winnerIds).toEqual(['C']);
    expect(result.matchups.find((item) => item.id === 'movein').winnerIds).toEqual(['C']);
  });

  it('rejects old driving-derived transit rows', () => {
    const input = base({ profile: { commute_mode: 'transit' } });
    expect(buildResultsInsights(input).matchups.find((item) => item.id === 'commute').status).toBe('unknown');
    input.commuteByPropertyId.A.mode = 'transit_google';
    input.commuteByPropertyId.B.mode = 'transit_google';
    expect(buildResultsInsights(input).matchups.find((item) => item.id === 'commute').winnerIds).toEqual(['B']);
  });

  it('uses the latest score timestamp as the reveal version', () => {
    expect(resultsVersion(base().scoresByPropertyId)).toBe('2026-01-02T00:00:00Z');
  });

  it('never treats a missing rent as a zero-cost winner', () => {
    const input = base();
    input.costLineItemsByPropertyId.A = [
      { category: 'monthly', label: 'Rent', source: 'needs_confirmation' },
      { category: 'monthly', label: 'Renters insurance', source: 'estimated', amount_min: 12, amount_max: 20 },
    ];
    input.costSummaryByPropertyId.A = { monthlyMin: 12, monthlyMax: 20, moveInMin: 0, moveInMax: 0 };
    expect(buildResultsInsights(input).matchups.find((item) => item.id === 'monthly').status).toBe('unknown');
  });
});
