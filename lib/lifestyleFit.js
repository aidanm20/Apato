import { haversineMeters } from '@/lib/geo';

// Turns raw nearby-amenity results into the spec's qualitative language
// (Strong Match / Possible Match / Potential Trade-Off) rather than a bare number.
export function describeLifestyleFit(property, amenities, categoryLabel) {
  if (amenities === undefined) {
    return { verdict: 'Insufficient Information', detail: `We couldn't check ${categoryLabel.toLowerCase()} for this property.` };
  }
  if (amenities.length === 0) {
    return { verdict: 'Potential Trade-Off', detail: `No ${categoryLabel.toLowerCase()} found nearby.` };
  }

  const distances = amenities
    .map((a) => haversineMeters(property.lat, property.lng, a.lat, a.lng))
    .filter((d) => d != null)
    .sort((a, b) => a - b);

  if (distances.length === 0) {
    return { verdict: 'Insufficient Information', detail: `${categoryLabel} found, but distance could not be estimated.` };
  }

  const nearestMeters = distances[0];
  const nearestWalkMin = Math.round(nearestMeters / 80); // ~80m/min walking pace
  const count = amenities.length;

  if (nearestMeters <= 500) {
    return {
      verdict: 'Strong Match',
      detail: `${count} ${categoryLabel.toLowerCase()} option${count === 1 ? '' : 's'} within about a ${nearestWalkMin}-minute walk.`,
    };
  }
  if (nearestMeters <= 1200) {
    return {
      verdict: 'Possible Match',
      detail: `The nearest ${categoryLabel.toLowerCase()} is about a ${nearestWalkMin}-minute walk away.`,
    };
  }
  return {
    verdict: 'Potential Trade-Off',
    detail: `${categoryLabel} is further out — the nearest option is about a ${nearestWalkMin}-minute walk.`,
  };
}
