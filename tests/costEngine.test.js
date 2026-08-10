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

  it('adds unresolved needs-based costs only when the profile requires them', () => {
    const items = computeAllCostLineItems(
      { rent: 3000, missing_fields: [], utilities_included: {} },
      { has_pet: true, needs_parking: true },
    );

    expect(items).toContainEqual(expect.objectContaining({ label: 'Parking', source: 'needs_confirmation' }));
    expect(items).toContainEqual(expect.objectContaining({ label: 'Pet rent (based on your need)', source: 'needs_confirmation' }));
  });
});
