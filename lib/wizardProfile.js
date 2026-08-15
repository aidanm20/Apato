import { normalizeLifestylePreferences, prioritiesFromLifestyle } from '@/lib/lifestyleProfile';
import { homePreferenceLists, normalizeHomePreferences } from '@/lib/homePreferences';

function cleanList(value) {
  return Array.isArray(value)
    ? value.map((item) => String(item).trim()).filter(Boolean)
    : [];
}

function splitList(value) {
  return String(value ?? '').split(',').map((item) => item.trim()).filter(Boolean);
}

function includesText(items, pattern) {
  return items.some((item) => pattern.test(item));
}

function budgetCeiling(value) {
  const amounts = String(value ?? '')
    .match(/[\d,]+/g)
    ?.map((amount) => Number(amount.replaceAll(',', '')))
    .filter((amount) => Number.isFinite(amount) && amount > 0) ?? [];
  return amounts.length ? Math.max(...amounts) : null;
}

function upsertById(items, next) {
  return [...items.filter((item) => item.id !== next.id), next];
}

function requirement({ id, field, kind = 'requirement', desiredValue, prohibitedValues, label, evidenceText }) {
  return {
    id,
    field,
    kind,
    strength: 'firm',
    ...(desiredValue !== undefined ? { desired_value: desiredValue } : {}),
    ...(prohibitedValues ? { prohibited_values: prohibitedValues } : {}),
    label,
    exceptions: [],
    source: 'profile',
    evidence_text: evidenceText,
  };
}

export function profileHasDecisionInputs(profile) {
  return Boolean(
    profile?.monthly_budget
    || profile?.commute_destination
    || profile?.commute_destination_address
    || profile?.must_haves?.length
    || profile?.avoid_conditions?.length
    || profile?.structured_requirements?.length
    || profile?.pairwise_preferences?.length
    || profile?.lifestyle_preferences?.interests?.length
    || profile?.lifestyle_preferences?.cuisines?.length
    || profile?.lifestyle_preferences?.grocery_habit
    || Object.keys(profile?.home_preferences?.ratings ?? {}).length,
  );
}

export function answersFromLegacyWizardSummary(text) {
  const summary = String(text ?? '').trim();
  const budget = summary.match(/My max rent is (.*?)\.\s*My commute destination is/i)?.[1]?.trim();
  const commute = summary.match(/My commute destination is (.*?)\.\s*(?:Must-haves:|Dealbreakers:|$)/i)?.[1]?.trim();
  const mustHaves = summary.match(/Must-haves:\s*(.*?)\.\s*(?:Dealbreakers:|$)/i)?.[1];
  const dealbreakers = summary.match(/Dealbreakers:\s*(.*?)\.?$/i)?.[1];
  if (!budget && !commute && !mustHaves && !dealbreakers) return null;
  return {
    ...(budget ? { budget } : {}),
    ...(commute ? { commute } : {}),
    must_haves: splitList(mustHaves),
    dealbreakers: splitList(dealbreakers),
  };
}

export function answersFromProfile(profile = {}) {
  const petDetails = profile.pet_details && typeof profile.pet_details === 'object'
    ? profile.pet_details
    : {};
  const parkingType = profile.parking_preferences?.type;
  const savedHome = normalizeHomePreferences(profile.home_preferences);
  const fallbackRatings = {
    ...Object.fromEntries(cleanList(profile.must_haves).map((label) => [label, 'must_have'])),
    ...Object.fromEntries(cleanList(profile.avoid_conditions).map((label) => [label, 'must_avoid'])),
  };
  const homePriorities = Object.keys(savedHome.ratings).length
    ? savedHome
    : normalizeHomePreferences(fallbackRatings);
  const budgetContext = String(profile.free_text_notes ?? '')
    .match(/Monthly housing budget context:\s*([^\n]+)/i)?.[1]?.trim() ?? '';
  const commuteAddress = profile.commute_destination_address ?? profile.commute_destination ?? '';

  return {
    ...(profile.monthly_budget ? {
      budget: { amount: Number(profile.monthly_budget), context: budgetContext },
    } : {}),
    ...(commuteAddress ? {
      commute: {
        address: commuteAddress,
        lat: profile.commute_lat ?? null,
        lng: profile.commute_lng ?? null,
        mode: profile.commute_mode ?? null,
      },
    } : {}),
    pet: profile.has_pet
      ? {
        id: petDetails.type ?? 'other',
        label: petDetails.type ? String(petDetails.type) : 'Other / multiple pets',
        hasPet: true,
        notes: petDetails.notes ?? (typeof profile.pet_details === 'string' ? profile.pet_details : ''),
      }
      : { id: 'none', label: 'No pet', hasPet: false },
    parking: profile.needs_parking
      ? {
        id: parkingType ?? 'on_site_required',
        label: parkingType ? String(parkingType) : 'On-site required',
        needsParking: true,
        maxMonthly: profile.parking_preferences?.max_monthly ?? null,
      }
      : { id: 'none', label: 'No parking needed', needsParking: false },
    home_priorities: homePriorities,
    lifestyle: normalizeLifestylePreferences(profile.lifestyle_preferences),
  };
}

export function updatesFromWizardAnswers(answers = {}, profile = {}) {
  const homeAnswer = answers.home_priorities && typeof answers.home_priorities === 'object'
    ? answers.home_priorities
    : null;
  const hasHomeAnswer = Boolean(homeAnswer)
    || Array.isArray(answers.must_haves)
    || Array.isArray(answers.dealbreakers);
  const homeLists = homeAnswer?.ratings ? homePreferenceLists(homeAnswer) : null;
  const mustHaves = cleanList(homeLists?.must_have ?? homeAnswer?.mustHaves ?? answers.must_haves);
  const avoidConditions = cleanList(homeLists?.must_avoid ?? homeAnswer?.dealbreakers ?? answers.dealbreakers);
  const petAnswer = answers.pet && typeof answers.pet === 'object' ? answers.pet : null;
  const parkingAnswer = answers.parking && typeof answers.parking === 'object' ? answers.parking : null;
  const budgetAnswer = answers.budget && typeof answers.budget === 'object'
    ? answers.budget
    : { amount: answers.budget, context: '' };
  const updates = hasHomeAnswer
    ? { must_haves: mustHaves, avoid_conditions: avoidConditions }
    : {};
  if (homeAnswer?.ratings) updates.home_preferences = normalizeHomePreferences(homeAnswer);
  if (petAnswer) {
    updates.has_pet = Boolean(petAnswer.hasPet);
    updates.pet_details = petAnswer.hasPet
      ? { type: petAnswer.id, notes: String(petAnswer.notes ?? '').trim() || null }
      : null;
  } else if (includesText(mustHaves, /pet-friendly/i)) {
    updates.has_pet = true;
  }
  if (parkingAnswer) {
    updates.needs_parking = Boolean(parkingAnswer.needsParking);
    updates.parking_preferences = {
      type: parkingAnswer.id,
      max_monthly: Number.isFinite(parkingAnswer.maxMonthly) ? parkingAnswer.maxMonthly : null,
    };
  } else if (includesText(mustHaves, /parking/i)) {
    updates.needs_parking = true;
  }
  const budget = budgetCeiling(budgetAnswer.amount);
  const budgetContext = String(budgetAnswer.context ?? '').trim();
  const commuteAnswer = answers.commute;
  const commute = String(
    commuteAnswer && typeof commuteAnswer === 'object'
      ? commuteAnswer.address ?? ''
      : commuteAnswer ?? '',
  ).trim();
  if (budget) updates.monthly_budget = budget;
  if (budgetContext) {
    const note = `Monthly housing budget context: ${budgetContext}`;
    const existing = String(profile.free_text_notes ?? '').trim();
    updates.free_text_notes = existing.includes(note) ? existing : [existing, note].filter(Boolean).join('\n');
  }
  if (commute) {
    updates.commute_destination_address = commute;
    if (commuteAnswer?.mode) updates.commute_mode = commuteAnswer.mode;
    if (
      commuteAnswer
      && typeof commuteAnswer === 'object'
      && Number.isFinite(commuteAnswer.lat)
      && Number.isFinite(commuteAnswer.lng)
    ) {
      updates.commute_lat = commuteAnswer.lat;
      updates.commute_lng = commuteAnswer.lng;
    } else if (commute !== profile.commute_destination_address) {
      updates.commute_lat = null;
      updates.commute_lng = null;
    }
  }

  if (answers.lifestyle && typeof answers.lifestyle === 'object') {
    const lifestyle = normalizeLifestylePreferences(answers.lifestyle);
    const retainedPriorities = (profile.priorities ?? []).filter((priority) => priority.source !== 'lifestyle_wizard');
    updates.lifestyle_preferences = lifestyle;
    updates.priorities = [...retainedPriorities, ...prioritiesFromLifestyle(lifestyle)];
  }

  let structured = [...(profile.structured_requirements ?? [])];
  if (budget) {
    structured = upsertById(structured, requirement({
      id: 'monthly_budget',
      field: 'monthly_rent',
      desiredValue: budget,
      label: 'Total monthly housing budget',
      evidenceText: budgetContext || `Selected $${budget.toLocaleString('en-US')} per month.`,
    }));
  }
  if (hasHomeAnswer) {
    structured = structured.filter((item) => !['wizard_elevator', 'wizard_laundry'].includes(item.id));
  }
  const activeMustHaves = hasHomeAnswer ? mustHaves : profile.must_haves ?? [];
  const activeAvoidConditions = hasHomeAnswer ? avoidConditions : profile.avoid_conditions ?? [];
  const wantsElevator = includesText(activeMustHaves, /elevator/i);
  const avoidsWalkUp = includesText(activeAvoidConditions, /walk-up|no elevator/i);
  if (wantsElevator || avoidsWalkUp) {
    const evidenceText = [...activeMustHaves, ...activeAvoidConditions]
      .filter((item) => /elevator|walk-up/i.test(item))
      .join('; ');
    structured = upsertById(structured, requirement({
      id: 'wizard_elevator',
      field: 'elevator',
      desiredValue: true,
      label: 'Elevator',
      evidenceText,
    }));
  }

  const wantsInUnitLaundry = includesText(activeMustHaves, /in-unit laundry|in unit laundry/i);
  const avoidsSharedLaundry = includesText(activeAvoidConditions, /shared laundry/i);
  if (wantsInUnitLaundry) {
    structured = upsertById(structured, requirement({
      id: 'wizard_laundry',
      field: 'laundry',
      desiredValue: 'in_unit',
      label: 'In-unit laundry',
      evidenceText: activeMustHaves.find((item) => /in-unit laundry|in unit laundry/i.test(item)),
    }));
  } else if (avoidsSharedLaundry) {
    structured = upsertById(structured, requirement({
      id: 'wizard_laundry',
      field: 'laundry',
      kind: 'dealbreaker',
      prohibitedValues: ['shared'],
      label: 'Shared laundry',
      evidenceText: activeAvoidConditions.find((item) => /shared laundry/i.test(item)),
    }));
  }
  updates.structured_requirements = structured;

  return updates;
}
