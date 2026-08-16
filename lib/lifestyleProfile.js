const INTERESTS = [
  { id: 'cafes', label: 'Cafés', icon: '☕', type: 'cafe', amenityLabel: 'Cafés' },
  { id: 'parks', label: 'Parks & outdoors', icon: '🌲', type: 'park', amenityLabel: 'Parks & green space' },
  { id: 'fitness', label: 'Fitness', icon: '🏋️', type: 'gym', amenityLabel: 'Fitness' },
  { id: 'restaurants_takeout', label: 'Restaurants & takeout', icon: '🍜', type: 'restaurant', amenityLabel: 'Restaurants & takeout' },
  { id: 'nightlife', label: 'Bars & nightlife', icon: '🌙', type: 'bar', amenityLabel: 'Bars & nightlife' },
  { id: 'live_music', label: 'Live music & culture', icon: '🎵', type: 'night_club', keyword: 'live music venue', amenityLabel: 'Live music & culture' },
  { id: 'movies', label: 'Movies', icon: '🎬', type: 'movie_theater', amenityLabel: 'Movie theaters' },
  { id: 'shops', label: 'Shops', icon: '🛍️', type: 'store', amenityLabel: 'Shops' },
  // Kept for profiles saved before the Daily life redesign.
  { id: 'museums_arts', label: 'Museums & galleries', icon: '🖼️', type: 'museum', keyword: 'art gallery museum', amenityLabel: 'Arts & museums', legacy: true },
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
  { id: 'walk_nearby', label: 'Walk to a nearby store', shortLabel: 'Walkable groceries', icon: '🚶' },
  { id: 'weekly_run', label: 'One big weekly run', shortLabel: 'Weekly grocery run', icon: '🛒' },
  { id: 'delivery', label: 'Usually order delivery', shortLabel: 'Grocery delivery', icon: '📦' },
  { id: 'specialty_markets', label: 'Specialty markets matter', shortLabel: 'Specialty markets', icon: '🥬' },
  { id: 'rarely_cook', label: 'I rarely cook', shortLabel: 'Rarely cook', icon: '🍽️' },
];

const HOME_ENVIRONMENTS = [
  { id: 'peace_quiet', label: 'Peace and quiet', shortLabel: 'Quieter evenings', icon: '😌' },
  { id: 'little_life', label: 'A little life outside', shortLabel: 'A little life outside', icon: '🏙️' },
  { id: 'middle_of_things', label: 'Right in the middle of things', shortLabel: 'In the middle of things', icon: '🎉' },
  { id: 'indifferent', label: 'I don’t really care', shortLabel: 'Any activity level', icon: '🤷' },
];

export const LIFESTYLE_OPTIONS = {
  interests: INTERESTS.filter((item) => !item.legacy),
  cuisines: CUISINES,
  groceryHabits: GROCERY_HABITS,
  homeEnvironments: HOME_ENVIRONMENTS,
};

function validIds(items, allowed, limit) {
  const allowedIds = new Set(allowed.map((item) => item.id));
  return [...new Set(Array.isArray(items) ? items : [])]
    .filter((id) => allowedIds.has(id))
    .slice(0, limit);
}

export function normalizeLifestylePreferences(value = {}) {
  const rawInterests = Array.isArray(value.interests) ? value.interests : [];
  const legacyQuiet = rawInterests.includes('quiet_time');
  const homeEnvironment = HOME_ENVIRONMENTS.some((item) => item.id === value.home_environment)
    ? value.home_environment
    : legacyQuiet
      ? 'peace_quiet'
      : null;
  return {
    interests: validIds(rawInterests.filter((id) => id !== 'quiet_time'), INTERESTS, 3),
    cuisines: validIds(value.cuisines, CUISINES, 2),
    grocery_habit: GROCERY_HABITS.some((item) => item.id === value.grocery_habit)
      ? value.grocery_habit
      : null,
    home_environment: homeEnvironment,
  };
}

// New databases store the original answers directly. Older databases retain
// only the derived lifestyle priorities, so recover the choices from their
// amenity keys instead of dropping Daily life and Vibe Fit from Results.
export function lifestylePreferencesFromProfile(profile = {}) {
  const explicit = normalizeLifestylePreferences(profile.lifestyle_preferences);
  const lifestylePriorities = (profile.priorities ?? []).filter(
    (priority) => priority.source === 'lifestyle_wizard',
  );
  if (!lifestylePriorities.length) return explicit;
  const interests = [];
  const cuisines = [];
  let groceryHabit = null;
  let homeEnvironment = null;

  for (const priority of lifestylePriorities) {
    const key = String(priority.amenity_key ?? '');
    if (key.startsWith('interest_')) {
      const interest = key.slice('interest_'.length);
      if (interest === 'quiet_time') homeEnvironment = 'peace_quiet';
      else interests.push(interest);
    }
    if (key.startsWith('cuisine_')) cuisines.push(key.slice('cuisine_'.length));
    if (key === 'daily_restaurants' || key === 'grocery_rarely_cook') groceryHabit = 'rarely_cook';
    if (key === 'grocery_delivery') groceryHabit = 'delivery';
    if (key === 'daily_grocery') {
      groceryHabit = /specialty/i.test(priority.dimension ?? '')
        ? 'specialty_markets'
        : Number(priority.weight) >= 4
          ? 'walk_nearby'
          : 'weekly_run';
    }
    if (key.startsWith('home_environment_')) {
      homeEnvironment = key.slice('home_environment_'.length);
    }
  }

  return normalizeLifestylePreferences({
    interests: explicit.interests.length ? explicit.interests : interests,
    cuisines: explicit.cuisines.length ? explicit.cuisines : cuisines,
    grocery_habit: explicit.grocery_habit ?? groceryHabit,
    home_environment: explicit.home_environment ?? homeEnvironment,
  });
}

function amenity({
  key,
  type,
  label,
  weight = 2,
  keyword = null,
  source = 'lifestyle',
  role = 'primary',
  scoringModel = 'nearby_access',
  preference = null,
}) {
  return {
    key,
    type,
    label,
    weight,
    keyword,
    source,
    role,
    scoring_model: scoringModel,
    preference,
    contributes_to_overall: false,
  };
}

// These lookups power a separate Daily life / Vibe Fit explanation. They are
// intentionally excluded from the main fit score: cuisine is a bonus, while
// a routine such as walking for groceries is stronger evidence than a tag.
export function lifestyleAmenityCategories(profile = {}) {
  const lifestyle = lifestylePreferencesFromProfile(profile);
  const categories = [];

  for (const id of lifestyle.interests) {
    const interest = INTERESTS.find((item) => item.id === id);
    if (!interest?.type) continue;
    categories.push(amenity({
      key: `interest_${interest.id}`,
      type: interest.type,
      label: interest.amenityLabel,
      keyword: interest.keyword,
      // "Rarely cook" is not a separate nearby-place category. It makes
      // restaurant access more important when that preference is present.
      weight: interest.id === 'restaurants_takeout' && lifestyle.grocery_habit === 'rarely_cook' ? 4 : 2,
      preference: interest.id === 'restaurants_takeout' && lifestyle.grocery_habit === 'rarely_cook'
        ? 'rarely_cook'
        : null,
    }));
  }

  // Cuisine only personalizes a restaurant preference; it never carries the
  // same decision weight as cost, commute, or an everyday routine.
  if (lifestyle.interests.includes('restaurants_takeout') || lifestyle.cuisines.length) {
    for (const id of lifestyle.cuisines) {
      const cuisine = CUISINES.find((item) => item.id === id);
      if (!cuisine) continue;
      categories.push(amenity({
        key: `cuisine_${cuisine.id}`,
        type: 'restaurant',
        label: `${cuisine.label} food`,
        keyword: `${cuisine.label} restaurant`,
        weight: 0.5,
        source: 'personalization',
        role: 'bonus',
        scoringModel: 'cuisine_bonus',
      }));
    }
  }

  if (['walk_nearby', 'weekly_run', 'specialty_markets'].includes(lifestyle.grocery_habit)) {
    categories.unshift(amenity({
      key: 'daily_grocery',
      type: 'supermarket',
      label: lifestyle.grocery_habit === 'specialty_markets' ? 'Specialty markets' : 'Groceries',
      keyword: lifestyle.grocery_habit === 'specialty_markets' ? 'specialty grocery market' : null,
      weight: lifestyle.grocery_habit === 'walk_nearby' ? 4 : lifestyle.grocery_habit === 'specialty_markets' ? 3 : 2,
      scoringModel: `grocery_${lifestyle.grocery_habit}`,
      preference: lifestyle.grocery_habit,
    }));
  } else if (
    lifestyle.grocery_habit === 'rarely_cook'
    && !categories.some((item) => item.type === 'restaurant' && item.role !== 'bonus')
  ) {
    categories.push(amenity({
      key: 'daily_restaurants',
      type: 'restaurant',
      label: 'Restaurants & takeout',
      weight: 3,
      scoringModel: 'nearby_access',
      preference: 'rarely_cook',
    }));
  }

  if (lifestyle.home_environment && lifestyle.home_environment !== 'indifferent') {
    categories.push(amenity({
      key: 'home_activity',
      type: 'bar',
      label: 'Nighttime activity',
      keyword: 'bar nightlife',
      weight: 2,
      role: 'context',
      scoringModel: 'home_activity',
      preference: lifestyle.home_environment,
    }));
  }

  return categories;
}

export function prioritiesFromLifestyle(value = {}) {
  const lifestyle = normalizeLifestylePreferences(value);
  const categories = lifestyleAmenityCategories({ lifestyle_preferences: lifestyle });
  const rows = categories.map((category) => ({
    dimension: category.label,
    weight: category.weight,
    source: 'lifestyle_wizard',
    amenity_key: category.key,
  }));

  // Choices that do not need a Places lookup still need to survive on older
  // databases where lifestyle_preferences has not been migrated yet.
  if (lifestyle.grocery_habit === 'delivery') {
    rows.push({ dimension: 'Grocery delivery', weight: 1, source: 'lifestyle_wizard', amenity_key: 'grocery_delivery' });
  }
  if (lifestyle.home_environment && lifestyle.home_environment !== 'indifferent') {
    rows.push({
      dimension: HOME_ENVIRONMENTS.find((item) => item.id === lifestyle.home_environment)?.label ?? 'Home environment',
      weight: 0,
      source: 'lifestyle_wizard',
      amenity_key: `home_environment_${lifestyle.home_environment}`,
    });
  }
  return rows;
}

export function lifestyleAcknowledgement(value = {}) {
  const lifestyle = normalizeLifestylePreferences(value);
  const phrases = [];
  const grocery = GROCERY_HABITS.find((item) => item.id === lifestyle.grocery_habit);
  const environment = HOME_ENVIRONMENTS.find((item) => item.id === lifestyle.home_environment);
  const interests = lifestyle.interests
    .map((id) => INTERESTS.find((item) => item.id === id)?.label.toLowerCase())
    .filter(Boolean);

  if (grocery) phrases.push(grocery.shortLabel.toLowerCase());
  phrases.push(...interests.slice(0, Math.max(0, 3 - phrases.length)));
  if (environment && environment.id !== 'indifferent' && phrases.length < 3) {
    phrases.push(environment.shortLabel.toLowerCase());
  }
  if (!phrases.length) return 'No pressure. I’ll keep Daily life neutral unless the listings reveal a meaningful difference.';
  const last = phrases.pop();
  const list = phrases.length ? `${phrases.join(', ')}, and ${last}` : last;
  return `Got it. I’ll pay extra attention to ${list}.`;
}

export function lifestyleGreetingLine(profile = {}) {
  const lifestyle = lifestylePreferencesFromProfile(profile);
  const firstInterest = INTERESTS.find((item) => item.id === lifestyle.interests[0]);
  const environment = HOME_ENVIRONMENTS.find((item) => item.id === lifestyle.home_environment);

  if (lifestyle.grocery_habit === 'walk_nearby') {
    return 'Groceries on foot? Your future weeknight self has excellent priorities.';
  }
  if (environment?.id === 'peace_quiet') {
    return 'Quieter evenings matter, so I’ll watch for neighborhood activity that could change the feel at home.';
  }
  if (firstInterest) {
    return `${firstInterest.label}—got it. I’ll see which place keeps that part of your week easy.`;
  }
  if (lifestyle.grocery_habit === 'delivery') {
    return 'Since groceries usually come to you, I won’t overvalue a supermarket just for being close.';
  }
  return null;
}

export function lifestyleSummaryItems(profile = {}) {
  const lifestyle = lifestylePreferencesFromProfile(profile);
  return {
    interests: lifestyle.interests.map((id) => INTERESTS.find((item) => item.id === id)?.label).filter(Boolean),
    cuisines: lifestyle.cuisines.map((id) => CUISINES.find((item) => item.id === id)?.label).filter(Boolean),
    groceryHabit: GROCERY_HABITS.find((item) => item.id === lifestyle.grocery_habit)?.label ?? null,
    homeEnvironment: HOME_ENVIRONMENTS.find((item) => item.id === lifestyle.home_environment)?.label ?? null,
  };
}
