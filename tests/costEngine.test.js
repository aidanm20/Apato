import { describe, expect, it } from 'vitest';
import {
  computeAllCostLineItems,
  computeMonthlyCosts,
  summarizeCosts,
} from '@/lib/costEngine';

describe('costEngine characterization', () => {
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
});
