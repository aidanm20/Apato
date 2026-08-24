import { describe, expect, it } from 'vitest';
import { buildResultsInsights, resultsVersion } from '@/lib/resultsInsights';

const properties = [{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }, { id: 'C', label: 'C' }];

function dimension(score, impact, display) {
  return { score, weight: 3, raw_value: score, display_value: display, included: true, exclusion_reason: null, impact, source: { type: 'test' } };
}

function score(base, penalty, dims, modifiers = [], status = 'clear') {
  return {
    base_score: base,
    overall_score: base + penalty,
    requirement_status: status,
    score_modifiers: modifiers,
    dimension_scores: dims,
    scoring_version: 2,
  };
}

describe('results insights', () => {
  it('ranks by the final score and explains why normal wins can differ from the winner', () => {
    const penalty = { requirement_id: 'pets', type: 'dealbreaker', label: 'Pets prohibited', nominal_amount: -30, applied_amount: -30, evidence: 'No pets', status: 'conflicts' };
    const result = buildResultsInsights({
      properties,
      scoresByPropertyId: {
        A: score(90, -30, { monthly_affordability: dimension(95, 12, '$2,700'), day_to_day: dimension(90, 10, 'Groceries + Cafés') }, [penalty], 'conflicts'),
        B: score(78, 0, { monthly_affordability: dimension(75, 6, '$2,900'), day_to_day: dimension(80, 8, 'Groceries + Cafés') }),
        C: score(72, 0, { monthly_affordability: dimension(65, 4, '$3,050'), day_to_day: dimension(70, 5, 'Groceries + Cafés') }),
      },
    });
    expect(result.ranking.map((item) => item.propertyId)).toEqual(['B', 'C', 'A']);
    expect(result.majorPenalties[0]).toMatchObject({ propertyId: 'A', applied_amount: -30 });
    expect(result.scoreEquations.A).toMatchObject({ baseScore: 90, finalScore: 60 });
    expect(result.biggestScoreDrivers.find((item) => item.id === 'monthly_affordability').winnerIds).toEqual(['A']);
  });

  it('uses an unrounded <=3 top tie and only assigns crowns when the gap is greater than 3', () => {
    const scoresByPropertyId = {
      A: score(88, 0, { commute: dimension(90, 10, '18 min') }),
      B: score(85.1, 0, { commute: dimension(80, 8, '23 min') }),
      C: score(69, 0, { commute: dimension(60, 3, '32 min') }),
    };
    const tied = buildResultsInsights({ properties, scoresByPropertyId });
    expect(tied.isTopTie).toBe(true);
    expect(tied.tieGroup).toEqual(['A', 'B']);
    expect(tied.crownByPropertyId).toEqual({});
    expect(tied.deterministicTake.headline).toBe('Too close to call');

    scoresByPropertyId.B.overall_score = 84.9;
    const clear = buildResultsInsights({ properties, scoresByPropertyId });
    expect(clear.isTopTie).toBe(false);
    expect(clear.tieGroup).toEqual(['A']);
    expect(clear.crownByPropertyId).toEqual({ A: 'gold', B: 'silver' });
  });

  it('lists excluded dimensions under Waiting on verification without a winner', () => {
    const excluded = { score: 80, weight: 3, raw_value: 20, display_value: '20 min', included: false, exclusion_reason: 'At least one option is missing reliable data', impact: 0, source: { type: 'route' } };
    const missing = { ...excluded, score: null, raw_value: null, display_value: 'Unavailable' };
    const result = buildResultsInsights({
      properties,
      scoresByPropertyId: {
        A: score(70, 0, { commute: excluded }),
        B: score(70, 0, { commute: missing }),
        C: score(70, 0, { commute: excluded }),
      },
    });
    expect(result.waitingOnVerification.dimensions[0]).toMatchObject({ id: 'commute', status: 'unknown', winnerIds: [] });
    expect(result.biggestScoreDrivers).toHaveLength(0);
  });

  it('hides a legacy Transit amenity when Commute is already present', () => {
    const transit = { ...dimension(95, 12, '1 nearby'), label: 'Transit' };
    const result = buildResultsInsights({
      properties,
      scoresByPropertyId: {
        A: score(80, 0, { commute: dimension(80, 8, '20 min'), amenity_transit_station: transit }),
        B: score(75, 0, { commute: dimension(70, 5, '25 min'), amenity_transit_station: transit }),
        C: score(70, 0, { commute: dimension(60, 2, '30 min'), amenity_transit_station: transit }),
      },
    });

    expect(result.activeDimensions.map((row) => row.label)).toContain('Commute');
    expect(result.activeDimensions.map((row) => row.label)).not.toContain('Transit');
  });

  it('groups a shared unknown must-have once and promotes a top-only unknown specifically', () => {
    const unknown = (preferenceLabel = 'Dishwasher') => ({ requirement_id: 'home:dishwasher', type: 'firm', label: `${preferenceLabel} is not confirmed`, preference_label: preferenceLabel, nominal_amount: 0, applied_amount: 0, evidence: `${preferenceLabel} is not confirmed`, status: 'unknown' });
    const allUnknown = buildResultsInsights({
      properties,
      scoresByPropertyId: {
        A: score(70, 0, {}, [unknown()], 'conditional'),
        B: score(75, 0, {}, [unknown()], 'conditional'),
        C: score(82, 0, {}, [unknown()], 'conditional'),
      },
    });
    expect(allUnknown.keyUncertainties).toHaveLength(1);
    expect(allUnknown.keyUncertainties[0]).toMatchObject({ id: 'requirements:common', label: 'Dishwasher', body: 'None of the listings confirms a dishwasher.' });

    const topOnlyUnknown = buildResultsInsights({
      properties,
      scoresByPropertyId: {
        A: score(70, 0, {}),
        B: score(75, 0, {}),
        C: score(82, 0, {}, [unknown()], 'conditional'),
      },
    });
    expect(topOnlyUnknown.keyUncertainties).toHaveLength(1);
    expect(topOnlyUnknown.keyUncertainties[0]).toMatchObject({ propertyId: 'C', label: 'Dishwasher is not confirmed' });
  });

  it('shows at most two confirmation cards and lets high-priority costs outrank smaller unknowns', () => {
    const excluded = (weight) => ({ score: null, weight, raw_value: null, display_value: 'Unknown', included: false, exclusion_reason: 'Missing reliable data', impact: 0, source: { type: 'test' } });
    const secureUnknown = { requirement_id: 'home:secure_entry', type: 'firm', label: 'Secure entry is not confirmed', preference_label: 'Doorman / secure entry', nominal_amount: 0, applied_amount: 0, evidence: 'Secure entry is not confirmed', status: 'unknown' };
    const result = buildResultsInsights({
      properties,
      scoresByPropertyId: {
        A: score(70, 0, { monthly_affordability: excluded(5), movein_affordability: excluded(5) }, [secureUnknown], 'conditional'),
        B: score(70, 0, { monthly_affordability: excluded(5), movein_affordability: excluded(5) }, [secureUnknown], 'conditional'),
        C: score(70, 0, { monthly_affordability: excluded(5), movein_affordability: excluded(5) }, [secureUnknown], 'conditional'),
      },
      costLineItemsByPropertyId: {
        A: [{ category: 'monthly', label: 'Electricity', source: 'needs_confirmation' }],
      },
    });

    expect(result.confirmationCards).toHaveLength(2);
    expect(result.confirmationCards.map((item) => item.id)).toEqual([
      'dimension:movein_affordability',
      'unknown_monthly_costs',
    ]);
  });

  it('uses scoring version and timestamp in the reveal version', () => {
    expect(resultsVersion({ A: { scoring_version: 2, computed_at: '2026-01-01' }, B: { scoring_version: 2, computed_at: '2026-01-02' } })).toBe('2:2026-01-02');
  });
});
