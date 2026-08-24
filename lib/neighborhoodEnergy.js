import { haversineMeters } from '@/lib/geo';
import { neighborhoodEnergyPreference } from '@/lib/lifestyleProfile';

export const ENERGY_SIGNAL_KEYS = [
  'energy_nightlife',
  'energy_restaurants',
  'energy_cafes',
  'energy_shops',
  'energy_major_roads',
];

const ROAD_CLASS_SEVERITY = {
  motorway: 100,
  motorway_link: 90,
  trunk: 90,
  trunk_link: 82,
  primary: 78,
  primary_link: 70,
  secondary: 58,
};

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function rawValue(row) {
  if (row?.raw && typeof row.raw === 'object') return row.raw;
  if (typeof row?.raw !== 'string') return {};
  try {
    return JSON.parse(row.raw);
  } catch {
    return {};
  }
}

function placeId(row) {
  const raw = rawValue(row);
  return raw.place_id ?? raw.id ?? row.id ?? `${row.placeName ?? row.place_name}:${row.lat}:${row.lng}`;
}

function within(property, rows, radiusMeters) {
  return (rows ?? []).filter((row) => {
    const distance = haversineMeters(property.lat, property.lng, row.lat, row.lng);
    return distance != null && distance <= radiusMeters;
  });
}

function nightlifeIntensity(count) {
  if (count === 0) return 5;
  if (count === 1) return 25;
  if (count === 2) return 40;
  if (count <= 4) return 60;
  if (count <= 7) return 80;
  return 100;
}

function commercialIntensity(count) {
  if (count === 0) return 5;
  if (count <= 5) return 20;
  if (count <= 12) return 40;
  if (count <= 25) return 60;
  if (count <= 40) return 80;
  return 100;
}

function roadExposure(rows) {
  let strongest = null;
  for (const row of rows ?? []) {
    const raw = rawValue(row);
    const roadClass = raw.properties?.class;
    const distance = Number(raw.properties?.tilequery?.distance);
    const severity = ROAD_CLASS_SEVERITY[roadClass];
    if (!severity || !Number.isFinite(distance)) continue;
    const distanceFactor = distance <= 40 ? 1 : distance <= 100 ? 0.85 : distance <= 200 ? 0.6 : distance <= 350 ? 0.35 : 0.15;
    const exposure = severity * distanceFactor;
    if (!strongest || exposure > strongest.score) {
      strongest = {
        score: exposure,
        distance_meters: Math.round(distance),
        road_class: roadClass,
        road_name: row.placeName ?? row.place_name ?? raw.properties?.name ?? null,
      };
    }
  }
  return strongest ?? { score: 0, distance_meters: null, road_class: null, road_name: null };
}

function fitLabel(score, preference) {
  const desired = preference.label.toLowerCase();
  if (score >= 82) return `Strong fit for ${desired}`;
  if (score >= 68) return `Good fit for ${desired}`;
  if (score >= 48) return `Mixed fit for ${desired}`;
  const { level } = preference;
  if (level <= 2) return 'May feel busier than you’d like';
  if (level >= 4) return 'May feel quieter than you’d like';
  return 'May not match your preferred balance';
}

function inferenceSummary({ nightlife, commercial, road }) {
  const roadText = road.score <= 20
    ? 'away from major roads'
    : road.score >= 60
      ? 'close to a major road'
      : 'with some major-road exposure';
  const nightlifeText = nightlife <= 25
    ? 'relatively little nightlife'
    : nightlife >= 75
      ? 'plenty of nightlife'
      : 'some nightlife';
  const commercialText = commercial <= 25
    ? 'lighter commercial activity'
    : commercial >= 75
      ? 'dense commercial activity'
      : 'a moderate amount of commercial activity';
  return `${roadText[0].toUpperCase()}${roadText.slice(1)}, with ${nightlifeText} and ${commercialText} nearby.`;
}

export function neighborhoodEnergyEvidence({ property, profile = {}, amenitiesByCategory = {} }) {
  const preference = neighborhoodEnergyPreference(profile);
  if (!preference) return null;

  const available = ENERGY_SIGNAL_KEYS.every((key) => Object.hasOwn(amenitiesByCategory, key));
  if (!available) {
    return {
      id: `${property.id}:neighborhood_energy`,
      category_key: 'neighborhood_energy',
      label: preference.label,
      score: null,
      role: 'primary',
      importance: 2,
      preference: preference.id,
      energy_level: preference.level,
      fit_label: null,
      summary: 'There is not enough comparable neighborhood context to score this preference yet.',
      signals: { available: false },
    };
  }

  const nightlifeRows = within(property, amenitiesByCategory.energy_nightlife, 800);
  const commercialRows = [
    ...within(property, amenitiesByCategory.energy_restaurants, 800),
    ...within(property, amenitiesByCategory.energy_cafes, 800),
    ...within(property, amenitiesByCategory.energy_shops, 800),
  ];
  const uniqueCommercial = new Map(commercialRows.map((row) => [placeId(row), row]));
  const road = roadExposure(amenitiesByCategory.energy_major_roads);
  const nightlife = nightlifeIntensity(nightlifeRows.length);
  const commercial = commercialIntensity(uniqueCommercial.size);
  const activity = nightlife * 0.45 + commercial * 0.55;
  const target = [10, 30, 50, 70, 90][preference.level - 1];
  const activityFit = clamp(100 - Math.abs(activity - target) * 1.35);
  const roadPenaltyWeight = [0.35, 0.3, 0.2, 0.12, 0.08][preference.level - 1];
  const score = clamp(activityFit - road.score * roadPenaltyWeight);

  return {
    id: `${property.id}:neighborhood_energy`,
    category_key: 'neighborhood_energy',
    label: preference.label,
    score,
    role: 'primary',
    importance: 2,
    preference: preference.id,
    energy_level: preference.level,
    fit_label: fitLabel(score, preference),
    summary: inferenceSummary({ nightlife, commercial, road }),
    signals: {
      available: true,
      nightlife: { count_within_800m: nightlifeRows.length, intensity: nightlife },
      commercial: { unique_count_within_800m: uniqueCommercial.size, intensity: commercial },
      major_road: road,
      activity_intensity: activity,
      target_activity: target,
    },
  };
}
