import { describe, expect, it } from 'vitest';
import {
  createVibeFit,
  vibeBonusItems,
  vibeFitFromStoredResults,
  vibeMatchItems,
} from '@/lib/vibeFit';

const profile = {
  lifestyle_preferences: {
    interests: ['museums_arts', 'movies'],
    cuisines: ['japanese'],
    grocery_habit: 'walk_nearby',
  },
};

const property = { id: 'B', label: 'B', lat: 40.75, lng: -73.98 };

describe('Vibe Fit evidence', () => {
  it('turns verified nearby places into emoji tags and a qualitative verdict', () => {
    const vibe = createVibeFit({
      property,
      propertyLabel: 'B',
      profile,
      amenitiesByCategory: {
        daily_grocery: [{ placeName: 'H Mart', lat: 40.751, lng: -73.98 }],
        interest_museums_arts: [
          { placeName: 'Gallery One', lat: 40.752, lng: -73.98 },
          { placeName: 'Museum Two', lat: 40.753, lng: -73.98 },
        ],
        interest_movies: [{ placeName: 'Cinema', lat: 40.754, lng: -73.98 }],
        cuisine_japanese: [{ placeName: 'Sushi Place', lat: 40.752, lng: -73.981 }],
      },
    });

    expect(vibe.verdict).toBe('Strong');
    expect(vibe.confidence).toBe('high');
    expect(vibe.tags).toContainEqual(expect.objectContaining({ emoji: '🛒', label: expect.stringContaining('H Mart') }));
    expect(vibe.tags).toContainEqual(expect.objectContaining({ emoji: '🖼️', label: expect.stringContaining('Arts & museums') }));
    expect(vibe.summary).toContain('B’s easiest match');
  });

  it('distinguishes verified zero results from data that was never checked', () => {
    const vibe = vibeFitFromStoredResults({
      property,
      propertyLabel: 'B',
      profile,
      amenityRows: [],
      dimensionScores: {
        amenity_daily_grocery: { score: 20 },
      },
    });

    expect(vibe.tags.find((tag) => tag.emoji === '🛒')?.label).toContain('No nearby options');
    expect(vibe.tags.find((tag) => tag.emoji === '🖼️')?.label).toContain('Not verified');
    expect(vibe.confidence).toBe('medium');
  });

  it('does not pretend to know the neighborhood vibe without place evidence', () => {
    const vibe = createVibeFit({ property, propertyLabel: 'B', profile, amenitiesByCategory: {} });

    expect(vibe.verdict).toBe('Not enough info');
    expect(vibe.confidence).toBe('low');
    expect(vibe.summary).toMatch(/isn’t enough verified/i);
  });

  it('exposes strong lifestyle evidence as explicit preference matches for Results', () => {
    const vibe = createVibeFit({
      property,
      propertyLabel: 'B',
      profile,
      amenitiesByCategory: {
        daily_grocery: [{ placeName: 'H Mart', lat: 40.751, lng: -73.98 }],
        cuisine_japanese: [{ placeName: 'Sushi Place', lat: 40.752, lng: -73.981 }],
      },
    });

    expect(vibeMatchItems(vibe)).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: 'Groceries', detail: expect.stringContaining('H Mart') }),
    ]));
    expect(vibeBonusItems(vibe)).toEqual([
      expect.objectContaining({ label: 'Japanese food', detail: expect.stringContaining('10-min walk') }),
    ]);
  });

  it('scores neighborhood energy from nightlife, commercial activity, and major roads together', () => {
    const quietProfile = {
      lifestyle_preferences: {
        interests: [],
        cuisines: [],
        grocery_habit: null,
        home_environment: 'peace_quiet',
      },
    };
    const vibe = createVibeFit({
      property,
      propertyLabel: 'B',
      profile: quietProfile,
      amenitiesByCategory: {
        energy_nightlife: [],
        energy_restaurants: [],
        energy_cafes: [],
        energy_shops: [],
        energy_major_roads: [],
      },
    });

    expect(vibe.evidence).toContainEqual(expect.objectContaining({
      category_key: 'neighborhood_energy',
      role: 'primary',
      score: expect.any(Number),
      signals: expect.objectContaining({ available: true }),
    }));
    expect(vibe.evidence.find((item) => item.category_key === 'neighborhood_energy')?.score).toBeGreaterThan(90);
    expect(vibe.version).toBe(3);
  });
});
