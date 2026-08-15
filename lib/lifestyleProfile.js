const INTERESTS = [
  { id: 'live_music', label: 'Live music', icon: '🎵', type: 'night_club', keyword: 'live music venue', amenityLabel: 'Live music' },
  { id: 'movies', label: 'Movies', icon: '🎬', type: 'movie_theater', amenityLabel: 'Movie theaters' },
  { id: 'museums_arts', label: 'Museums & galleries', icon: '🎨', type: 'museum', keyword: 'art gallery museum', amenityLabel: 'Arts & museums' },
  { id: 'fitness', label: 'Fitness', icon: '🏋️', type: 'gym', amenityLabel: 'Fitness' },
  { id: 'parks', label: 'Parks & outdoors', icon: '🌳', type: 'park', amenityLabel: 'Parks & green space' },
  { id: 'nightlife', label: 'Bars & nightlife', icon: '🌙', type: 'bar', amenityLabel: 'Nightlife' },
  { id: 'cafes', label: 'Cafés & reading', icon: '☕', type: 'cafe', amenityLabel: 'Cafés' },
  { id: 'quiet_time', label: 'Quiet time at home', icon: '📚' },
];

const CUISINES = [
  { id: 'chinese', label: 'Chinese', icon: '🥟' },
  { id: 'japanese', label: 'Japanese', icon: '🍣' },
  { id: 'korean', label: 'Korean', icon: '🍲' },
  { id: 'italian', label: 'Italian', icon: '🍝' },
  { id: 'mexican', label: 'Mexican', icon: '🌮' },
  { id: 'indian', label: 'Indian', icon: '🍛' },
  { id: 'mediterranean', label: 'Mediterranean', icon: '🫒' },
  { id: 'vegetarian', label: 'Vegetarian / vegan', icon: '🥗' },
];

const GROCERY_HABITS = [
  { id: 'walk_nearby', label: 'Walk to a nearby store', icon: '🚶' },
  { id: 'weekly_run', label: 'One big weekly grocery run', icon: '🛒' },
  { id: 'delivery', label: 'Usually order delivery', icon: '📦' },
  { id: 'specialty_markets', label: 'Shop at specialty markets', icon: '🧺' },
  { id: 'rarely_cook', label: 'Rarely cook', icon: '🍽️' },
];

export const LIFESTYLE_OPTIONS = {
  interests: INTERESTS,
  cuisines: CUISINES,
  groceryHabits: GROCERY_HABITS,
};

function validIds(items, allowed, limit) {
  const allowedIds = new Set(allowed.map((item) => item.id));
  return [...new Set(Array.isArray(items) ? items : [])]
    .filter((id) => allowedIds.has(id))
    .slice(0, limit);
}

export function normalizeLifestylePreferences(value = {}) {
  return {
    interests: validIds(value.interests, INTERESTS, 3),
    cuisines: validIds(value.cuisines, CUISINES, 2),
    grocery_habit: GROCERY_HABITS.some((item) => item.id === value.grocery_habit)
      ? value.grocery_habit
      : null,
  };
}

function amenity({ key, type, label, weight = 2, keyword = null, source = 'lifestyle' }) {
  return { key, type, label, weight, keyword, source };
}

// Converts the lightweight Daily life answers into real nearby-place lookups.
// Keep this list intentionally bounded: at most three interests, two cuisines,
// and one grocery-related category can be queried for a profile.
export function lifestyleAmenityCategories(profile = {}) {
  const lifestyle = normalizeLifestylePreferences(profile.lifestyle_preferences);
  const categories = [];

  for (const id of lifestyle.interests) {
    const interest = INTERESTS.find((item) => item.id === id);
    if (!interest?.type) continue;
    categories.push(amenity({
      key: `interest_${interest.id}`,
      type: interest.type,
      label: interest.amenityLabel,
      keyword: interest.keyword,
      weight: 2,
    }));
  }

  for (const id of lifestyle.cuisines) {
    const cuisine = CUISINES.find((item) => item.id === id);
    if (!cuisine) continue;
    categories.push(amenity({
      key: `cuisine_${cuisine.id}`,
      type: 'restaurant',
      label: `${cuisine.label} food`,
      keyword: `${cuisine.label} restaurant`,
      weight: 2,
    }));
  }

  if (['walk_nearby', 'weekly_run', 'specialty_markets'].includes(lifestyle.grocery_habit)) {
    categories.unshift(amenity({
      key: 'daily_grocery',
      type: 'supermarket',
      label: lifestyle.grocery_habit === 'specialty_markets' ? 'Grocery & specialty markets' : 'Grocery access',
      keyword: lifestyle.grocery_habit === 'specialty_markets' ? 'specialty grocery market' : null,
      weight: lifestyle.grocery_habit === 'walk_nearby' ? 4 : 2,
    }));
  } else if (lifestyle.grocery_habit === 'rarely_cook' && !categories.some((item) => item.type === 'restaurant')) {
    categories.push(amenity({ key: 'daily_restaurants', type: 'restaurant', label: 'Restaurants', weight: 3 }));
  }

  return categories;
}

export function prioritiesFromLifestyle(value = {}) {
  return lifestyleAmenityCategories({ lifestyle_preferences: value }).map((category) => ({
    dimension: category.label,
    weight: category.weight,
    source: 'lifestyle_wizard',
    amenity_key: category.key,
  }));
}

export function lifestyleGreetingLine(profile = {}) {
  const lifestyle = normalizeLifestylePreferences(profile.lifestyle_preferences);
  const firstInterest = INTERESTS.find((item) => item.id === lifestyle.interests[0]);
  const firstCuisine = CUISINES.find((item) => item.id === lifestyle.cuisines[0]);

  if (firstInterest?.id === 'live_music') {
    return 'Live music—nice. I’ll pay attention to nearby venues and what getting home after a show could look like.';
  }
  if (firstInterest?.id === 'quiet_time') {
    return 'A calm home base matters to you, so I’ll pay extra attention to nighttime activity and street noise.';
  }
  if (firstInterest) {
    return `${firstInterest.label}—got it. I’ll look at how each neighborhood fits that part of your life.`;
  }
  if (firstCuisine) {
    return `${firstCuisine.label} food, got it. I’ll check whether it’s genuinely nearby or something you’d need to travel for.`;
  }
  if (lifestyle.grocery_habit === 'walk_nearby') {
    return 'Since you usually shop for groceries on foot, I’ll pay extra attention to everyday grocery access.';
  }
  if (lifestyle.grocery_habit === 'delivery') {
    return 'Since groceries usually come to you, I’ll keep delivery access and the trip from the lobby to your door in mind.';
  }
  return null;
}

export function lifestyleSummaryItems(profile = {}) {
  const lifestyle = normalizeLifestylePreferences(profile.lifestyle_preferences);
  return {
    interests: lifestyle.interests.map((id) => INTERESTS.find((item) => item.id === id)?.label).filter(Boolean),
    cuisines: lifestyle.cuisines.map((id) => CUISINES.find((item) => item.id === id)?.label).filter(Boolean),
    groceryHabit: GROCERY_HABITS.find((item) => item.id === lifestyle.grocery_habit)?.label ?? null,
  };
}
