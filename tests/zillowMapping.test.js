import { describe, expect, it } from 'vitest';
import { normalizeZillowDetail } from '@/lib/zillowMapping';

describe('Zillow detail mapping', () => {
  it('keeps a direct single-listing price fixed even when building floor plans contain a range', () => {
    const result = normalizeZillowDetail({
      homeStatus: 'FOR_RENT',
      price: 2525,
      floorPlans: [
        { name: '1 bed', minPrice: 2525, maxPrice: 2950 },
        { name: '2 bed', minPrice: 3300, maxPrice: 3600 },
      ],
    });

    expect(result.rent).toBe(2525);
    expect(result.rent_min).toBe(2525);
    expect(result.rent_max).toBe(3600);
    expect(result.rent_is_estimate).toBe(false);
  });

  it('still marks a community floor-plan price as a starting estimate', () => {
    const result = normalizeZillowDetail({
      floorPlans: [{ name: '1 bed', minPrice: 2525, maxPrice: 2950 }],
    });

    expect(result.rent).toBe(2525);
    expect(result.rent_is_estimate).toBe(true);
  });

  it('describes object-shaped parking policies instead of stringifying them as "[object Object]"', () => {
    const result = normalizeZillowDetail({
      buildingAttributes: {
        detailedParkingPolicies: [
          { type: 'Garage', fee: 50 },
          { type: 'SurfaceLot' },
        ],
      },
    });

    expect(result.parking_info).toBe('Garage ($50/mo), Surface Lot');
  });

  it('still handles plain string parking arrays', () => {
    const result = normalizeZillowDetail({
      resoFacts: { parkingFeatures: ['Garage', 'OffStreet'] },
    });

    expect(result.parking_info).toBe('Garage, Off Street');
  });
});
