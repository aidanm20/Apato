import { describe, expect, it } from 'vitest';
import {
  computeAllCostLineItems,
  computeMonthlyCosts,
  costLineItemsWithFallback,
  summarizeCosts,
  utilityCostBreakdown,
} from '@/lib/costEngine';

describe('costEngine characterization', () => {
  it('rebuilds missing cost rows from listing rent instead of presenting $0', () => {
    const items = costLineItemsWithFallback(
      { rent: 2950, missing_fields: ['utilities_included'] },
      {},
      [],
    );
    const summary = summarizeCosts(items);

    expect(items).toContainEqual(expect.objectContaining({ label: 'Rent', amount_min: 2950 }));
    expect(summary.monthlyMin).toBeGreaterThanOrEqual(2950);
    expect(summary.monthlyMax).toBeGreaterThanOrEqual(2950);
  });

  it('keeps unknown utilities unresolved and out of the numeric total', () => {
    const items = computeMonthlyCosts({ rent: 2750, missing_fields: ['utilities_included'] });
    const summary = summarizeCosts(items);

    expect(items).toContainEqual(expect.objectContaining({
      label: 'Utilities',
      source: 'needs_confirmation',
      amount_min: null,
      amount_max: null,
    }));
    expect(summary).toEqual({
      monthlyMin: 2762,
      monthlyMax: 2770,
      moveInMin: 0,
      moveInMax: 0,
      // Ranking fills unknown utilities with the same regional estimate for
      // every listing (electric + gas + internet: $120–$210).
      comparableMonthlyMin: 2882,
      comparableMonthlyMax: 2980,
      comparableMonthly: 2931,
      estimatedUnknownMonthly: 165,
      unresolvedCount: 1,
    });
  });

  it('uses an explicit utility override without treating it as an estimate', () => {
    const items = computeMonthlyCosts({
      rent: 2750,
      utilities_included: { heat: false, hot_water: true },
      utility_cost_overrides: { heat: 65 },
    });

    expect(items).toContainEqual(expect.objectContaining({
      label: 'Heat',
      source: 'listed',
      amount_min: 65,
      amount_max: 65,
    }));
    expect(items).toContainEqual(expect.objectContaining({
      label: 'Hot Water',
      source: 'included',
      amount_min: 0,
      amount_max: 0,
    }));
  });

  it('keeps omitted utility statuses unknown while estimating explicitly tenant-paid utilities', () => {
    const items = computeMonthlyCosts({
      rent: 2525,
      utilities_included: { electricity: false, gas: false },
    });

    expect(items).toContainEqual(expect.objectContaining({
      label: 'Electricity', source: 'estimated', amount_min: 50, amount_max: 90,
    }));
    expect(items).toContainEqual(expect.objectContaining({
      label: 'Gas', source: 'estimated', amount_min: 20, amount_max: 45,
    }));
    expect(items).toContainEqual(expect.objectContaining({
      label: 'Heat', source: 'needs_confirmation', amount_min: null, amount_max: null,
    }));
  });

  it('refreshes a generic utility row and exposes the utilities included in rent', () => {
    const items = costLineItemsWithFallback({
      rent: 2850,
      utilities_included: { heat: true, hot_water: true, internet: true },
    }, {}, [
      { category: 'monthly', label: 'Rent', source: 'listed', amount_min: 2850, amount_max: 2850 },
      { category: 'monthly', label: 'Utilities', source: 'needs_confirmation', amount_min: null, amount_max: null },
    ]);
    const utilities = utilityCostBreakdown(items);

    expect(items).not.toContainEqual(expect.objectContaining({ label: 'Utilities' }));
    expect(utilities.includedLabels).toEqual(['Heat', 'Hot Water', 'Internet']);
    expect(utilities.hasUnknown).toBe(true);
    expect(utilities.hasPaid).toBe(false);
  });

  it('adds unresolved needs-based costs only when the profile requires them', () => {
    const items = computeAllCostLineItems(
      { rent: 3000, missing_fields: [], utilities_included: {} },
      { has_pet: true, needs_parking: true },
    );

    expect(items).toContainEqual(expect.objectContaining({ label: 'Parking', source: 'needs_confirmation' }));
    expect(items).toContainEqual(expect.objectContaining({ label: 'Pet rent (based on your need)', source: 'needs_confirmation' }));
  });

  it('keeps required-fee caveats unresolved and calculates a month-based deposit', () => {
    const items = computeAllCostLineItems({
      rent: 2525,
      required_fees_status: 'unconfirmed',
      deposit_rule: { type: 'months_of_rent', multiplier: 1 },
    });

    expect(items).toContainEqual(expect.objectContaining({
      label: 'Other required recurring fees', source: 'needs_confirmation',
    }));
    expect(items).toContainEqual(expect.objectContaining({
      label: 'Security deposit', amount_min: 2525, amount_max: 2525,
    }));
  });

  it('uses the renter share for affordability while preserving the full apartment cost', () => {
    const items = [
      { category: 'monthly', label: 'Rent', source: 'listed', amount_min: 3000, amount_max: 3000 },
      { category: 'monthly', label: 'Electricity', source: 'estimated', amount_min: 100, amount_max: 100 },
      { category: 'monthly', label: 'Renters insurance', source: 'estimated', amount_min: 20, amount_max: 20 },
      { category: 'monthly', label: 'Parking', source: 'listed', amount_min: 200, amount_max: 200 },
      { category: 'movein', label: "First month's rent", source: 'listed', amount_min: 3000, amount_max: 3000 },
      { category: 'movein', label: 'Application fee', source: 'listed', amount_min: 50, amount_max: 50 },
    ];
    const summary = summarizeCosts(items, {
      household: { split_method: 'equal', total_people: 2, user_share_percent: 50 },
    });
    expect(summary).toMatchObject({
      monthlyMin: 1770,
      monthlyMax: 1770,
      totalMonthlyMin: 3320,
      moveInMin: 1550,
      totalMoveInMin: 3050,
      hasCostShare: true,
      sharePercent: 50,
      totalPeople: 2,
    });
  });
});
