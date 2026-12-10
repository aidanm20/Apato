// Scenario tests with made-up listings, run through the real cost engine and
// scorer, checking that the final score ranks things the way a typical
// first-time / Gen Z renter would expect.
import { describe, expect, it } from 'vitest';
import { computeAllCostLineItems, summarizeCosts } from '@/lib/costEngine';
import { computePriorityFit } from '@/lib/priorityFit';
import { buildResultsInsights } from '@/lib/resultsInsights';
import { resultCardSummary } from '@/lib/resultCardSummary';

const TENANT_PAYS_ELECTRIC_GAS_INTERNET = {
  heat: true, hot_water: true, water: true, electricity: false, gas: false, internet: false,
};

function listing(id, overrides = {}) {
  return {
    id,
    label: id,
    user_confirmed: true,
    missing_fields: [],
    fact_states: {},
    lat: 40.68,
    lng: -73.95,
    ...overrides,
  };
}

function score(properties, profile, extra = {}) {
  const costLineItemsByPropertyId = {};
  const costSummaryByPropertyId = {};
  for (const property of properties) {
    const items = computeAllCostLineItems(property, profile);
    costLineItemsByPropertyId[property.id] = items;
    costSummaryByPropertyId[property.id] = summarizeCosts(items, profile);
  }
  const context = {
    costLineItemsByPropertyId,
    costSummaryByPropertyId,
    commuteByPropertyId: {},
    amenitiesByPropertyId: Object.fromEntries(properties.map((property) => [property.id, {}])),
    amenityCategories: [],
    vibeFitsByPropertyId: {},
    ...extra,
  };
  const scores = computePriorityFit(properties, profile, context);
  const insights = buildResultsInsights({ properties, scoresByPropertyId: scores, costLineItemsByPropertyId });
  return { scores, insights, costSummaryByPropertyId, context };
}

describe('scoring balance with sample listings', () => {
  it('does not let a listing that hides its utilities look cheaper (the screenshot bug)', () => {
    // A: $1,995 rent, listing says nothing about utilities.
    // B: $1,845 rent, honestly lists electric/gas/internet as tenant-paid.
    // The old engine left A's unknown utilities at $0 and judged by the max,
    // so A "won on lower monthly costs" while the card showed B as cheaper.
    const properties = [
      listing('A', { rent: 1995 }),
      listing('B', { rent: 1845, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET }),
    ];
    const profile = { monthly_budget: 2000, must_haves: ['In-unit laundry'] };
    const { scores, insights, costSummaryByPropertyId } = score(properties, profile);

    expect(costSummaryByPropertyId.A.comparableMonthly).toBeGreaterThan(costSummaryByPropertyId.B.comparableMonthly);
    expect(scores.B.dims.monthly_affordability.score).toBeGreaterThan(scores.A.dims.monthly_affordability.score);
    expect(insights.ranking[0].propertyId).toBe('B');

    // The card text must agree with the card's own price, and never say an
    // option both wins and loses on monthly cost.
    const cardA = resultCardSummary(insights, 'A', properties, costSummaryByPropertyId, {});
    const cardB = resultCardSummary(insights, 'B', properties, costSummaryByPropertyId, {});
    expect(cardB.strength).toBe('This option wins on lower monthly costs.');
    expect(cardA.strength).not.toBe('This option wins on lower monthly costs.');
    expect(cardB.tradeoff ?? '').not.toMatch(/higher monthly cost/);
  });

  it('judges a "starting at" rent by its middle estimate, not its worst case', () => {
    // Both listed at $1,800; B is a "starting at" price. B can be a bit
    // pricier but shouldn't be treated as if it were 15% more.
    const properties = [
      listing('A', { rent: 1800, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET }),
      listing('B', { rent: 1800, rent_is_estimate: true, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET }),
    ];
    const { scores } = score(properties, { monthly_budget: 2400 });
    const gap = scores.A.overall_score - scores.B.overall_score;
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(30);
  });

  it('still rewards saving money when both listings are under budget', () => {
    // $300/mo is $3,600 a year. The old curve scored both at 100.
    const properties = [
      listing('A', { rent: 2100, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET }),
      listing('B', { rent: 2400, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET }),
    ];
    const { scores } = score(properties, { monthly_budget: 3000 });
    expect(scores.A.dims.monthly_affordability.score).toBe(100);
    expect(scores.B.dims.monthly_affordability.score).toBeLessThan(85);
    expect(scores.B.dims.monthly_affordability.score).toBeGreaterThan(55);
  });

  it('lets a much shorter commute beat a small rent saving, but not a huge one', () => {
    const profile = {
      monthly_budget: 2500,
      commute_destination_address: 'Union Square',
      commute_mode: 'drive',
    };
    const commutes = { A: { durationMinutes: 55, mode: 'drive' }, B: { durationMinutes: 20, mode: 'drive' } };

    const small = score([
      listing('A', { rent: 2050, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET }),
      listing('B', { rent: 2150, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET }),
    ], profile, { commuteByPropertyId: commutes });
    expect(small.insights.ranking[0].propertyId).toBe('B');

    const huge = score([
      listing('A', { rent: 1700, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET }),
      listing('B', { rent: 2600, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET }),
    ], profile, { commuteByPropertyId: commutes });
    expect(huge.insights.ranking[0].propertyId).toBe('A');
  });

  it('caps nearby-amenity weight so five picked categories cannot outvote rent', () => {
    const categories = ['gym', 'cafe', 'grocery', 'park', 'bar'].map((key) => ({ key, label: key, weight: 5, source: 'priority' }));
    const near = (property) => ({ lat: property.lat + 0.001, lng: property.lng });
    const far = (property) => ({ lat: property.lat + 0.02, lng: property.lng });
    const A = listing('A', { rent: 1900, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET });
    const B = listing('B', { rent: 2500, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET });
    const { scores, insights } = score([A, B], { monthly_budget: 2600 }, {
      amenityCategories: categories,
      amenitiesByPropertyId: {
        A: Object.fromEntries(categories.map((category) => [category.key, [far(A)]])),
        B: Object.fromEntries(categories.map((category) => [category.key, [near(B)]])),
      },
    });
    const amenityWeight = Object.entries(scores.A.dims)
      .filter(([key, dim]) => key.startsWith('amenity_') && dim.included)
      .reduce((sum, [, dim]) => sum + dim.weight, 0);
    expect(amenityWeight).toBeCloseTo(6, 5);
    expect(insights.ranking[0].propertyId).toBe('A');
  });

  it('treats a small size difference as small', () => {
    const properties = [
      listing('A', { rent: 2000, sqft: 650, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET }),
      listing('B', { rent: 2000, sqft: 620, utilities_included: TENANT_PAYS_ELECTRIC_GAS_INTERNET }),
    ];
    const { scores } = score(properties, { monthly_budget: 2400, priorities: [{ dimension: 'space', weight: 3 }] });
    expect(scores.A.dims.space.score).toBe(100);
    expect(scores.B.dims.space.score).toBeGreaterThan(85);
  });

  it('penalizes shared laundry less than no laundry against an in-unit must-have', () => {
    const properties = [
      listing('A', { rent: 2000, fact_states: { laundry: { status: 'confirmed_present', value: 'shared' } } }),
      listing('B', { rent: 2000, fact_states: { laundry: { status: 'confirmed_present', value: 'none' } } }),
    ];
    const { scores } = score(properties, { monthly_budget: 2400, must_haves: ['In-unit laundry'] });
    expect(scores.A.applied_penalty).toBe(-12);
    expect(scores.B.applied_penalty).toBe(-20);
  });

  it('scores a Zillow-style small-city listing sensibly against its budget', () => {
    // Shaped like a pasted Zillow listing: $820 2-bed, central AC, washer/dryer
    // hookups only, electricity and water billed separately ("Varies").
    const prairie = listing('A', {
      rent: 820,
      rent_is_estimate: true,
      deposit_amount: 600,
      application_fee: 45,
      other_movein_fees: { 'Redecoration fee': 125 },
      utilities_included: { electricity: false, water: false },
      fact_states: { air_conditioning: { status: 'confirmed_present', value: true } },
    });
    const pricier = listing('B', {
      rent: 1150,
      deposit_amount: 1150,
      utilities_included: { electricity: false, water: true, heat: true },
      fact_states: { air_conditioning: { status: 'confirmed_present', value: true } },
    });
    const { scores, costSummaryByPropertyId, insights } = score([prairie, pricier], { monthly_budget: 1200, movein_budget: 1500 });
    // Unknown gas/internet/heat lines are filled, never silently $0.
    expect(costSummaryByPropertyId.A.estimatedUnknownMonthly).toBeGreaterThan(0);
    expect(costSummaryByPropertyId.A.comparableMonthly).toBeLessThan(costSummaryByPropertyId.B.comparableMonthly);
    expect(insights.ranking[0].propertyId).toBe('A');
    expect(scores.A.overall_score).toBeGreaterThan(85);
  });
});
