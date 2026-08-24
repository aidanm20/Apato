import { describe, expect, it } from 'vitest';
import {
  lifestyleAcknowledgement,
  lifestyleAmenityCategories,
  lifestyleGreetingLine,
  lifestylePreferencesFromProfile,
  lifestyleSummaryItems,
  normalizeLifestylePreferences,
  prioritiesFromLifestyle,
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
    expect(HOME_AVOID_OPTIONS.map((item) => item.label)).not.toContain('Shared laundry');
    expect(HOME_AVOID_OPTIONS).toHaveLength(5);
    expect(HOME_WANT_OPTIONS).toHaveLength(6);
  });

  it('migrates the old negative shared-laundry question to the single in-unit laundry preference', () => {
    expect(normalizeHomePreferences({ ratings: {
      'Shared laundry': 'must_avoid',
    } })).toEqual({ ratings: {
      'In-unit laundry': 'must_have',
    } });
    expect(normalizeHomePreferences({ ratings: {
      'Shared laundry': 'prefer_avoid',
    } })).toEqual({ ratings: {
      'In-unit laundry': 'nice_to_have',
    } });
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
      .toMatch(/^Live music & culture—got it\./);
    expect(lifestyleGreetingLine({ lifestyle_preferences: {} })).toBeNull();
  });

  it('keeps word-limited custom Vibe choices without inventing unsupported scoring categories', () => {
    const lifestyle = normalizeLifestylePreferences({
      interests: ['parks', 'other'],
      other_interest: 'public library pottery studio swimming pool community garden extra',
      cuisines: ['other'],
      other_cuisine: 'Thai',
      grocery_habit: 'other',
      other_grocery_habit: 'Farmers market on weekends',
      home_environment: 'other',
      other_home_environment: 'Calm inside social nearby',
    });
    const categories = lifestyleAmenityCategories({ lifestyle_preferences: lifestyle });
    const summary = lifestyleSummaryItems({ lifestyle_preferences: lifestyle });

    expect(lifestyle.other_interest).toBe('public library pottery studio swimming pool community garden');
    expect(categories).not.toContainEqual(expect.objectContaining({ key: 'interest_other' }));
    expect(categories).toContainEqual(expect.objectContaining({
      key: 'cuisine_other',
      label: 'Thai food',
      keyword: 'Thai restaurant',
      role: 'bonus',
    }));
    expect(summary).toMatchObject({
      interests: ['Parks & outdoors', 'public library pottery studio swimming pool community garden'],
      cuisines: ['Thai'],
      groceryHabit: 'Farmers market on weekends',
      homeEnvironment: 'Calm inside social nearby',
    });
  });

  it('separates home environment from nearby amenities and treats cuisine as a bonus', () => {
    const lifestyle = normalizeLifestylePreferences({
      interests: ['quiet_time', 'restaurants_takeout', 'parks'],
      cuisines: ['japanese'],
      grocery_habit: 'walk_nearby',
    });
    const categories = lifestyleAmenityCategories({ lifestyle_preferences: lifestyle });

    expect(lifestyle).toMatchObject({
      interests: ['restaurants_takeout', 'parks'],
      home_environment: 'peace_quiet',
    });
    expect(categories).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'daily_grocery', weight: 4, contributes_to_overall: false }),
      expect.objectContaining({ key: 'cuisine_japanese', role: 'bonus', weight: 0.5 }),
      expect.objectContaining({ key: 'energy_nightlife', role: 'energy_signal', provider: 'google_places' }),
      expect.objectContaining({ key: 'energy_major_roads', role: 'energy_signal', provider: 'mapbox_streets' }),
    ]));
    expect(categories).not.toContainEqual(expect.objectContaining({ key: 'home_activity' }));
    expect(lifestyleAcknowledgement(lifestyle)).toContain('walkable groceries');
  });

  it('turns rarely cooking into stronger restaurant importance instead of a separate category', () => {
    const categories = lifestyleAmenityCategories({
      lifestyle_preferences: {
        interests: ['restaurants_takeout', 'parks'],
        cuisines: [],
        grocery_habit: 'rarely_cook',
      },
    });

    expect(categories).toContainEqual(expect.objectContaining({
      key: 'interest_restaurants_takeout',
      type: 'restaurant',
      weight: 4,
      preference: 'rarely_cook',
    }));
    expect(categories).not.toContainEqual(expect.objectContaining({ key: 'grocery_rarely_cook' }));
    expect(prioritiesFromLifestyle({
      interests: ['restaurants_takeout', 'parks'],
      cuisines: [],
      grocery_habit: 'rarely_cook',
    })).not.toContainEqual(expect.objectContaining({ dimension: 'Rarely cook' }));

    expect(lifestyleAmenityCategories({
      lifestyle_preferences: { interests: [], cuisines: ['japanese'], grocery_habit: 'rarely_cook' },
    })).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'daily_restaurants', role: 'primary', weight: 3 }),
      expect.objectContaining({ key: 'cuisine_japanese', role: 'bonus' }),
    ]));
  });

  it('recovers lifestyle answers from priorities created by older databases', () => {
    const profile = {
      priorities: [
        { dimension: 'Movie theaters', weight: 2, source: 'lifestyle_wizard', amenity_key: 'interest_movies' },
        { dimension: 'Parks & green space', weight: 2, source: 'lifestyle_wizard', amenity_key: 'interest_parks' },
        { dimension: 'Japanese food', weight: 2, source: 'lifestyle_wizard', amenity_key: 'cuisine_japanese' },
        { dimension: 'Commute', weight: 5, source: 'wizard' },
      ],
    };

    expect(lifestylePreferencesFromProfile(profile)).toEqual({
      interests: ['movies', 'parks'],
      cuisines: ['japanese'],
      grocery_habit: null,
      home_environment: null,
    });
    expect(lifestyleAmenityCategories(profile)).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'interest_movies', type: 'movie_theater' }),
      expect.objectContaining({ key: 'interest_parks', type: 'park' }),
      expect.objectContaining({ key: 'cuisine_japanese', type: 'restaurant' }),
    ]));
  });
});
