// Deterministic must-have check against the concrete fields we actually track.
// Free-text must_haves the user typed are surfaced but not auto-verified —
// we never claim to confirm something we can't check.
export function evaluateMustHaves(property, profile) {
  const fails = [];
  const warnings = [];

  if (profile?.has_pet) {
    const policy = (property.pet_policy || '').toLowerCase();
    if (!property.pet_policy) {
      warnings.push('Pet policy not specified');
    } else if (policy.includes('no pets') || policy.includes('not allowed')) {
      fails.push('Pets not allowed');
    }
  }

  if (profile?.needs_parking) {
    const info = (property.parking_info || '').toLowerCase();
    if (!property.parking_info) {
      warnings.push('Parking availability not specified');
    } else if (info.includes('no parking') || info.includes('not available')) {
      warnings.push('No on-site parking (may need off-site)');
    }
  }

  if (profile?.monthly_budget && property.rent != null && property.rent > profile.monthly_budget * 1.1) {
    fails.push(`Rent ($${property.rent}) is well over your $${profile.monthly_budget} budget`);
  }

  if ((property.missing_fields?.length ?? 0) >= 6) {
    warnings.push('Many details still unconfirmed');
  }

  const status = fails.length > 0 ? 'fail' : warnings.length > 0 ? 'warning' : 'ok';
  return { status, fails, warnings };
}
