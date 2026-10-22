import { describe, expect, it } from 'vitest';
import { normalizeZillowDetail } from '@/lib/zillowMapping';
import { deriveAmenityFacts } from '@/lib/amenityTaxonomy';

describe('zillow laundry mapping', () => {
  it('does not treat washer/dryer hookups as in-unit laundry', () => {
    const mapped = normalizeZillowDetail({ buildingAttributes: { appliances: ['WasherDryerHookups'] } });
    expect(mapped.laundry).toBeNull();
  });

  it('still reads an actual washer/dryer as in-unit', () => {
    const mapped = normalizeZillowDetail({ buildingAttributes: { appliances: ['Washer', 'Dryer'] } });
    expect(mapped.laundry).toMatchObject({ value: 'in_unit' });
  });
});

describe('amenity fact matching', () => {
  it('matches whole words only', () => {
    const facts = deriveAmenityFacts({ building: { Other: ['Carpool program'] } });
    expect(facts.pool).toBeUndefined();
  });

  it('matches plurals and multi-word amenities', () => {
    const facts = deriveAmenityFacts({ building: { Fitness: ['Swimming Pools'] }, unit: { Cooling: ['Central Air'] } });
    expect(facts.pool).toMatchObject({ status: 'confirmed_present' });
    expect(facts.air_conditioning).toMatchObject({ status: 'confirmed_present' });
  });
});
