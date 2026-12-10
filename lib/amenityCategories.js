// Maps free-text priority dimensions (from the AI needs-conversation) to
// Google Places "type" values worth checking nearby. Matched by substring so
// "grocery access", "grocery", "supermarket" all resolve the same way.
export const AMENITY_CATEGORY_KEYWORDS = [
  { keywords: ['grocery', 'supermarket'], type: 'supermarket', label: 'Grocery' },
  { keywords: ['green space', 'park', 'nature'], type: 'park', label: 'Parks & Green Space' },
  { keywords: ['gym', 'fitness'], type: 'gym', label: 'Gym' },
  { keywords: ['restaurant', 'dining', 'food scene'], type: 'restaurant', label: 'Restaurants' },
  { keywords: ['cafe', 'coffee'], type: 'cafe', label: 'Cafes' },
  { keywords: ['transit', 'subway', 'train'], type: 'transit_station', label: 'Transit' },
  { keywords: ['pharmacy'], type: 'pharmacy', label: 'Pharmacy' },
  { keywords: ['school'], type: 'school', label: 'Schools' },
];

export function matchAmenityCategories(priorities = []) {
  const matched = [];
  for (const priority of priorities) {
    const text = (priority.dimension || '').toLowerCase();
    const category = AMENITY_CATEGORY_KEYWORDS.find((c) => c.keywords.some((kw) => text.includes(kw)));
    if (category && !matched.some((m) => m.type === category.type)) {
      matched.push({ ...category, key: category.type, weight: priority.weight ?? 3, source: 'priority' });
    }
  }
  return matched;
}

export function buildAmenityCategories(profile = {}) {
  const priorityCategories = matchAmenityCategories(
    (profile?.priorities ?? []).filter((priority) => priority.source !== 'lifestyle_wizard'),
  );
  const categories = [...lifestyleAmenityCategories(profile), ...priorityCategories];
  const seen = new Set();
  return categories.filter((category) => {
    const signature = category.role === 'energy_signal'
      ? `energy_signal:${category.key}`
      : `${category.provider ?? 'google_places'}:${category.type}:${category.keyword ?? ''}`;
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
}
import { lifestyleAmenityCategories } from '@/lib/lifestyleProfile';
