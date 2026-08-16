// Deterministic must-have check against the concrete fields we actually track.
// Free-text must_haves the user typed are surfaced but not auto-verified —
// we never claim to confirm something we can't check.
import { computeAllCostLineItems, summarizeCosts } from '@/lib/costEngine';
import { selectedRequirementChecks } from '@/lib/requirementVerification';

function petPolicyConflict(policy, petType) {
  const text = String(policy ?? '').toLowerCase();
  if (/no pets|not allowed/.test(text)) return 'Pets not allowed';
  if (petType === 'dog' && /cats? only|only cats?/.test(text)) return 'Pet policy does not allow dogs';
  if (petType === 'cat' && /dogs? only|only dogs?/.test(text)) return 'Pet policy does not allow cats';
  return null;
}

export function evaluateMustHaves(property, profile) {
  const fails = [];
  const warnings = [];

  const hasPetNeed = profile?.has_pet || (profile?.must_haves ?? []).some((item) => /pet-friendly/i.test(item));
  if (hasPetNeed) {
    const policy = (property.pet_policy || '').toLowerCase();
    const policyConflict = petPolicyConflict(policy, profile?.pet_details?.type);
    if (!property.pet_policy) {
      warnings.push('Pet policy not specified');
    } else if (policyConflict) {
      fails.push(policyConflict);
    } else if (/details not specified|contact|restrictions apply/.test(policy)) {
      warnings.push('Pet restrictions still need confirmation');
    }
  }

  if (profile?.needs_parking) {
    const info = (property.parking_info || '').toLowerCase();
    if (!property.parking_info) {
      warnings.push('Parking availability not specified');
    } else if (info.includes('no parking') || info.includes('not available')) {
      if (profile.parking_preferences?.type === 'on_site_required') {
        fails.push('Required on-site parking is not available');
      } else {
        warnings.push('No on-site parking (may need off-site)');
      }
    }
  }

  for (const check of selectedRequirementChecks(property, profile)) {
    if (check.status === 'conflicts') fails.push(check.message);
    if (check.status === 'unknown') warnings.push(check.message);
  }

  if (profile?.monthly_budget && property.rent != null) {
    const costs = summarizeCosts(computeAllCostLineItems(property, profile), profile);
    if (costs.monthlyMax > profile.monthly_budget * 1.1) {
      fails.push(`Estimated total monthly housing cost ($${costs.monthlyMax}) is well over your $${profile.monthly_budget} budget`);
    }
    if (costs.unresolvedCount > 0) {
      warnings.push('Some recurring housing costs still need confirmation');
    }
  }

  if ((property.missing_fields?.length ?? 0) >= 6) {
    warnings.push('Many details still unconfirmed');
  }

  const status = fails.length > 0 ? 'fail' : warnings.length > 0 ? 'warning' : 'ok';
  return { status, fails: [...new Set(fails)], warnings: [...new Set(warnings)] };
}
