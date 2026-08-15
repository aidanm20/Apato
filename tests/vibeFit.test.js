import { describe, expect, it } from 'vitest';
import { createVibeFit, vibeFitFromStoredResults } from '@/lib/vibeFit';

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

    expect(vibe.verdict).toBe('Feels like your scene');
    expect(vibe.confidence).toBe('high');
    expect(vibe.tags).toContainEqual(expect.objectContaining({ emoji: '🛒', label: expect.stringContaining('H Mart') }));
    expect(vibe.tags).toContainEqual(expect.objectContaining({ emoji: '🎨', label: expect.stringContaining('Arts & museums') }));
    expect(vibe.summary).toContain('B looks strongest');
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

    expect(vibe.tags.find((tag) => tag.emoji === '🛒')?.label).toContain('Limited grocery access');
    expect(vibe.tags.find((tag) => tag.emoji === '🎨')?.label).toContain('not verified');
    expect(vibe.confidence).toBe('medium');
  });

  it('does not pretend to know the neighborhood vibe without place evidence', () => {
    const vibe = createVibeFit({ property, propertyLabel: 'B', profile, amenitiesByCategory: {} });

    expect(vibe.verdict).toBe('Not enough info');
    expect(vibe.confidence).toBe('low');
    expect(vibe.summary).toMatch(/isn’t enough verified/i);
  });
});
