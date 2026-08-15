import { describe, expect, it } from 'vitest';
import {
  lifestyleAmenityCategories,
  lifestyleGreetingLine,
  normalizeLifestylePreferences,
} from '@/lib/lifestyleProfile';
import {
  HOME_AVOID_OPTIONS,
  HOME_WANT_OPTIONS,
  homePreferenceLists,
  normalizeHomePreferences,
} from '@/lib/homePreferences';

describe('home and lifestyle preferences', () => {
  it('keeps only known tags and four supported buckets', () => {
    expect(normalizeHomePreferences({ ratings: {
      'Walk-up': 'must_avoid',
      'Outdoor space': 'nice_to_have',
      Unknown: 'must_have',
      Dishwasher: 'maybe',
    } })).toEqual({ ratings: {
      'Walk-up': 'must_avoid',
      'Outdoor space': 'nice_to_have',
    } });

    expect(homePreferenceLists({ ratings: { 'Walk-up': 'must_avoid' } }).must_avoid).toEqual(['Walk-up']);
  });

  it('keeps positive and negative tags on separate, focused pages', () => {
    expect(HOME_AVOID_OPTIONS.map((item) => item.label)).not.toContain('Outdoor space');
    expect(HOME_AVOID_OPTIONS).toHaveLength(6);
    expect(HOME_WANT_OPTIONS).toHaveLength(6);
  });

  it('bounds optional lifestyle selections and creates cuisine-specific lookups', () => {
    const lifestyle = normalizeLifestylePreferences({
      interests: ['live_music', 'parks', 'fitness', 'nightlife'],
      cuisines: ['korean', 'chinese', 'japanese'],
      grocery_habit: 'walk_nearby',
    });
    const categories = lifestyleAmenityCategories({ lifestyle_preferences: lifestyle });

    expect(lifestyle.interests).toHaveLength(3);
    expect(lifestyle.cuisines).toHaveLength(2);
    expect(categories).toContainEqual(expect.objectContaining({
      key: 'cuisine_korean', type: 'restaurant', keyword: 'Korean restaurant',
    }));
    expect(categories[0]).toEqual(expect.objectContaining({ key: 'daily_grocery', weight: 4 }));
  });

  it('grounds the friendly greeting in an explicit user answer', () => {
    expect(lifestyleGreetingLine({ lifestyle_preferences: { interests: ['live_music'] } }))
      .toMatch(/^Live music—nice\./);
    expect(lifestyleGreetingLine({ lifestyle_preferences: {} })).toBeNull();
  });
});
