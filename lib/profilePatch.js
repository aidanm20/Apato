import { ProfilePatchSchema } from '@/lib/ai/contracts';

function upsertById(items, next) {
  const index = items.findIndex((item) => item.id === next.id);
  if (index === -1) return [...items, next];
  return items.map((item, itemIndex) => itemIndex === index ? next : item);
}

export function applyProfilePatch(profile = {}, inputPatch = {}) {
  const patch = ProfilePatchSchema.parse(inputPatch);
  const updates = {};
  let requirements = [...(profile.structured_requirements ?? [])];
  let preferences = [...(profile.pairwise_preferences ?? [])];

  for (const operation of patch.operations) {
    if (operation.op === 'set_budget') updates.monthly_budget = operation.value;
    if (operation.op === 'set_commute_destination') {
      updates.commute_destination_address = operation.value;
      if (operation.value !== profile.commute_destination_address) {
        updates.commute_lat = null;
        updates.commute_lng = null;
      }
    }

    if (operation.op === 'upsert_requirement') {
      requirements = upsertById(requirements, operation.requirement);
      updates.structured_requirements = requirements;
    }

    if (operation.op === 'update_requirement_strength') {
      const index = requirements.findIndex((requirement) => requirement.id === operation.requirement_id);
      if (index !== -1) {
        requirements = requirements.map((requirement, itemIndex) => itemIndex === index
          ? { ...requirement, strength: operation.strength, source: 'conversation', evidence_text: operation.evidence_text }
          : requirement);
        updates.structured_requirements = requirements;
      }
    }

    if (operation.op === 'upsert_pairwise_preference') {
      preferences = upsertById(preferences, operation.preference);
      updates.pairwise_preferences = preferences;
    }

    if (operation.op === 'add_requirement_exception') {
      const index = requirements.findIndex((requirement) => requirement.id === operation.requirement_id);
      if (index !== -1) {
        requirements = requirements.map((requirement, itemIndex) => itemIndex === index
          ? {
            ...requirement,
            exceptions: [...(requirement.exceptions ?? []), operation.exception],
            source: 'conversation',
            evidence_text: operation.evidence_text,
          }
          : requirement);
        updates.structured_requirements = requirements;
      }
    }

    if (operation.op === 'remove_requirement') {
      requirements = requirements.filter((requirement) => requirement.id !== operation.requirement_id);
      updates.structured_requirements = requirements;
    }
  }

  return updates;
}

export function profileAfterPatch(profile, patch) {
  return { ...profile, ...applyProfilePatch(profile, patch) };
}
