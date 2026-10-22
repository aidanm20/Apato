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

// Trimmed from a real Oct 2026 maxcopell/zillow-detail-scraper result — the
// actor renamed its fields (listingAddress, listingFloorPlans, listingPhotos…)
// and the old mapping silently produced all nulls.
const currentActorShape = {
  homeType: 'APARTMENT',
  coordinates: { latitude: 40.808559, longitude: -73.931965 },
  addressOrUrlFromInput: 'https://www.zillow.com/apartments/bronx-ny/third-at-bankside/ChHgmV/#udp-441567469',
  listingAddress: { full: '2385 3rd Ave, Bronx, NY 10451', street: '2385 3rd Ave' },
  listingPrice: { currency: 'USD' },
  listingPhotos: [{ url: 'https://example.com/1.jpg' }, { url: 'https://example.com/2.jpg' }],
  listingFloorPlans: [
    {
      name: '1N', bedrooms: 1, bathrooms: 1, livingArea: 699, minPrice: 3227, maxPrice: 3257,
      leaseTerm: '12 Months', availableFrom: '2026-10-24T07:00:00.000Z',
      units: [{ zpid: '441567469', price: 3257, livingArea: 699 }, { zpid: '466165138', price: 3227 }],
    },
    { name: '2N', bedrooms: 2, bathrooms: 2, livingArea: 1000, minPrice: 4497, maxPrice: 4497, units: [{ zpid: '458990960', price: 4497 }] },
  ],
  buildingAttributes: {
    appliances: ['Dryer', 'Dishwasher', 'Washer'],
    petPolicies: ['Cats', 'SmallDogs'],
    communityRooms: ['FitnessCenter'],
    parkingTypes: ['Unknown'],
    detailedParkingPolicies: [{ parkingType: 'other' }],
    customPropertyAmenities: ['On-Site Parking', 'Other'],
  },
};

describe('current actor output shape', () => {
  it('maps the renamed fields', () => {
    const mapped = normalizeZillowDetail(currentActorShape);
    expect(mapped).toMatchObject({
      address: '2385 3rd Ave, Bronx, NY 10451',
      lat: 40.808559,
      image_urls: ['https://example.com/1.jpg', 'https://example.com/2.jpg'],
      beds: 1,
      baths: 1,
      lease_term_months: 12,
      available_date: '2026-10-24',
      pet_policy: 'Allowed: Cats, Small Dogs',
      parking_info: 'On-Site Parking',
      laundry: { value: 'in_unit' },
    });
    expect(mapped.floor_plans).toHaveLength(2);
  });

  it('uses the unit the URL points at instead of the cheapest plan', () => {
    const mapped = normalizeZillowDetail(currentActorShape);
    expect(mapped).toMatchObject({ rent: 3257, rent_min: 3257, rent_max: 3257, rent_is_estimate: false, sqft: 699 });
  });

  it('falls back to the cheapest plan as a "starting at" price without a unit in the URL', () => {
    const mapped = normalizeZillowDetail({ ...currentActorShape, addressOrUrlFromInput: 'https://www.zillow.com/apartments/x/' });
    expect(mapped).toMatchObject({ rent: 3227, rent_min: 3227, rent_max: 4497, rent_is_estimate: true });
  });

  it('ignores "Unknown" placeholder values', () => {
    const mapped = normalizeZillowDetail({
      listingAddress: { full: '523 E 148th St, Bronx, NY 10455' },
      buildingAttributes: { petPolicies: ['Unknown'], parkingTypes: ['Unknown'], communityRooms: ['Unknown'] },
    });
    expect(mapped).toMatchObject({ pet_policy: null, parking_info: null, amenities: {} });
  });
});
