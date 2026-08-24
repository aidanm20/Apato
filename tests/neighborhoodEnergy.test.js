import { describe, expect, it } from 'vitest';
import { neighborhoodEnergyEvidence } from '@/lib/neighborhoodEnergy';

const property = { id: 'A', lat: 40.75, lng: -73.98 };
const quietProfile = {
  lifestyle_preferences: {
    interests: [],
    cuisines: [],
    grocery_habit: null,
    home_environment: 'peace_quiet',
  },
};

function place(id, latOffset = 0.001) {
  return {
    id,
    placeName: id,
    lat: property.lat + latOffset,
    lng: property.lng,
    raw: { place_id: id },
  };
}

function signals(overrides = {}) {
  return {
    energy_nightlife: [],
    energy_restaurants: [],
    energy_cafes: [],
    energy_shops: [],
    energy_major_roads: [],
    ...overrides,
  };
}

function nearbyPrimaryRoad(distance = 30) {
  return {
    placeName: 'Busy Avenue',
    lat: property.lat,
    lng: property.lng,
    raw: {
      properties: {
        class: 'primary',
        name: 'Busy Avenue',
        tilequery: { distance },
      },
    },
  };
}

describe('neighborhood energy inference', () => {
  it('rates low activity away from major roads as a strong quiet fit', () => {
    const evidence = neighborhoodEnergyEvidence({
      property,
      profile: quietProfile,
      amenitiesByCategory: signals(),
    });

    expect(evidence.fit_label).toBe('Strong fit for peace and quiet');
    expect(evidence.score).toBeGreaterThan(90);
    expect(evidence.signals).toMatchObject({
      nightlife: { count_within_800m: 0 },
      commercial: { unique_count_within_800m: 0 },
      major_road: { score: 0 },
    });
  });

  it('does not call a commercially dense major-road location quiet just because bars are sparse', () => {
    const commercial = Array.from({ length: 18 }, (_, index) => place(`shop-${index}`, 0.001 + index * 0.00001));
    const evidence = neighborhoodEnergyEvidence({
      property,
      profile: quietProfile,
      amenitiesByCategory: signals({
        energy_shops: commercial,
        energy_major_roads: [nearbyPrimaryRoad()],
      }),
    });

    expect(evidence.signals.nightlife.count_within_800m).toBe(0);
    expect(evidence.signals.commercial.unique_count_within_800m).toBe(18);
    expect(evidence.signals.major_road.score).toBeGreaterThan(70);
    expect(evidence.score).toBeLessThan(50);
  });

  it('never treats a major road as a positive lively signal', () => {
    const livelyProfile = {
      lifestyle_preferences: { ...quietProfile.lifestyle_preferences, home_environment: 'middle_of_things' },
    };
    const active = Array.from({ length: 20 }, (_, index) => place(`restaurant-${index}`, 0.001 + index * 0.00001));
    const withoutRoad = neighborhoodEnergyEvidence({
      property,
      profile: livelyProfile,
      amenitiesByCategory: signals({ energy_restaurants: active }),
    });
    const withRoad = neighborhoodEnergyEvidence({
      property,
      profile: livelyProfile,
      amenitiesByCategory: signals({ energy_restaurants: active, energy_major_roads: [nearbyPrimaryRoad()] }),
    });

    expect(withRoad.score).toBeLessThanOrEqual(withoutRoad.score);
  });

  it('waits when one of the comparable signals was not checked', () => {
    const incomplete = signals();
    delete incomplete.energy_major_roads;
    const evidence = neighborhoodEnergyEvidence({
      property,
      profile: quietProfile,
      amenitiesByCategory: incomplete,
    });

    expect(evidence.score).toBeNull();
    expect(evidence.signals.available).toBe(false);
  });
});
