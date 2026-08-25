import { describe, expect, it } from 'vitest';
import { sampleComparison } from '@/lib/sampleComparison';
import { buildResultsInsights } from '@/lib/resultsInsights';

function sampleInsights() {
  return buildResultsInsights({
    properties: sampleComparison.properties,
    profile: sampleComparison.profile,
    scoresByPropertyId: sampleComparison.scoresByPropertyId,
    costLineItemsByPropertyId: sampleComparison.costLineItemsByPropertyId,
    costSummaryByPropertyId: sampleComparison.costSummaryByPropertyId,
    commuteByPropertyId: sampleComparison.commuteByPropertyId,
  });
}

describe('sample comparison', () => {
  it('uses the current score shape and produces distinct gold and silver winners', () => {
    const insights = sampleInsights();

    expect(insights.isTopTie).toBe(false);
    expect(insights.ranking.map((item) => item.propertyId)).toEqual(['B', 'C', 'A']);
    expect(insights.crownByPropertyId).toEqual({ B: 'gold', C: 'silver' });
    expect(insights.activeDimensions.map((item) => item.id)).toContain('day_to_day');
  });

  it('uses the same two-card confirmation limit as live results', () => {
    const insights = sampleInsights();

    expect(insights.confirmationCards).toHaveLength(2);
    expect(insights.confirmationCards.map((item) => item.id)).toEqual([
      'unknown_monthly_costs',
      'monthly_rent_vs_commute',
    ]);
  });
});
