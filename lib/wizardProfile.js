import {
  lifestylePreferencesFromProfile,
  normalizeLifestylePreferences,
  prioritiesFromLifestyle,
} from '@/lib/lifestyleProfile';
import { homePreferenceLists, homePreferencesFromProfile, normalizeHomePreferences } from '@/lib/homePreferences';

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

function prefixedNote(text, prefix) {
  return String(text ?? '').split('\n')
    .find((line) => line.startsWith(prefix))
    ?.slice(prefix.length).trim() ?? '';
}

function replacePrefixedNote(text, prefix, value) {
  const retained = String(text ?? '').split('\n').filter((line) => line && !line.startsWith(prefix));
  const cleaned = String(value ?? '').replace(/\s+/g, ' ').trim();
  return [...retained, ...(cleaned ? [`${prefix}${cleaned}`] : [])].join('\n') || null;
}

function removeById(items, id) {
  return items.filter((item) => item.id !== id);
}

function priorityWeight(profile, dimension, fallback = 3) {
  return Number(profile?.priorities?.find((item) => item.dimension === dimension)?.weight ?? fallback);
}

function requirementValue(profile, id) {
  const value = profile?.structured_requirements?.find((item) => item.id === id)?.desired_value;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function hasRequirement(profile, id) {
  return Boolean(profile?.structured_requirements?.some((item) => item.id === id));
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
    || profile?.lifestyle_preferences?.home_environment
    || profile?.priorities?.some((priority) => priority.source === 'lifestyle_wizard')
    || profile?.priorities?.some((priority) => priority.source === 'home_priority_setup')
    || prefixedNote(profile?.free_text_notes, 'Vibe note: ')
    || prefixedNote(profile?.free_text_notes, 'Day-to-day note: ')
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
  profile = profile ?? {};
  const petDetails = profile.pet_details && typeof profile.pet_details === 'object'
    ? profile.pet_details
    : {};
  const parkingType = profile.parking_preferences?.type;
  const homePriorities = homePreferencesFromProfile(profile);
  const budgetContext = String(profile.free_text_notes ?? '')
    .match(/Monthly housing budget context:\s*([^\n]+)/i)?.[1]?.trim() ?? '';
  const commuteAddress = profile.commute_destination_address ?? profile.commute_destination ?? '';

  return {
    ...(profile.monthly_budget ? {
      budget: {
        amount: Number(profile.monthly_budget),
        maximum: Number(profile.monthly_budget),
        comfortable: requirementValue(profile, 'comfortable_monthly_budget'),
        moveIn: profile.movein_budget != null ? Number(profile.movein_budget) : null,
        importance: priorityWeight(profile, 'monthly_affordability'),
        moveInImportance: priorityWeight(profile, 'movein_affordability', priorityWeight(profile, 'monthly_affordability')),
        context: budgetContext,
      },
    } : {}),
    space: { importance: priorityWeight(profile, 'space') },
    ...(commuteAddress ? {
      commute: {
        skip: false,
        address: commuteAddress,
        lat: profile.commute_lat ?? null,
        lng: profile.commute_lng ?? null,
        mode: profile.commute_mode ?? null,
        targetMinutes: null,
        importance: priorityWeight(profile, 'commute'),
      },
    } : {
      commute: { skip: hasRequirement(profile, 'commute_skipped'), address: '', lat: null, lng: null, mode: null, targetMinutes: null, importance: priorityWeight(profile, 'commute') },
    }),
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
    household: {
      sharing: profile.household?.split_method === 'equal' && Number(profile.household?.total_people) > 1,
      totalPeople: Number(profile.household?.total_people) > 1 ? Number(profile.household.total_people) : 2,
      splitMethod: profile.household?.split_method ?? 'equal',
      userSharePercent: Number(profile.household?.user_share_percent) || null,
    },
    home_priorities: homePriorities,
    lifestyle: { ...lifestylePreferencesFromProfile(profile), importance: priorityWeight(profile, 'day_to_day', 3) },
    day_to_day_note: prefixedNote(profile.free_text_notes, 'Vibe note: ')
      || prefixedNote(profile.free_text_notes, 'Day-to-day note: '),
  };
}

export function updatesFromWizardAnswers(answers = {}, profile = {}) {
  profile = profile ?? {};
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
  const budget = budgetCeiling(budgetAnswer.maximum ?? budgetAnswer.amount);
  const comfortableBudget = budgetCeiling(budgetAnswer.comfortable);
  const moveInBudget = budgetCeiling(budgetAnswer.moveIn ?? budgetAnswer.movein);
  const budgetContext = String(budgetAnswer.context ?? '').trim();
  const commuteAnswer = answers.commute;
  const commute = String(
    commuteAnswer && typeof commuteAnswer === 'object'
      ? commuteAnswer.address ?? ''
      : commuteAnswer ?? '',
  ).trim();
  if (budget) updates.monthly_budget = budget;
  if (Object.hasOwn(budgetAnswer, 'moveIn') || Object.hasOwn(budgetAnswer, 'movein')) {
    updates.movein_budget = moveInBudget;
  }
  if (budgetContext) {
    const note = `Monthly housing budget context: ${budgetContext}`;
    const existing = String(profile.free_text_notes ?? '').trim();
    updates.free_text_notes = existing.includes(note) ? existing : [existing, note].filter(Boolean).join('\n');
  }
  if (commuteAnswer?.skip === true) {
    updates.commute_destination_address = null;
    updates.commute_lat = null;
    updates.commute_lng = null;
    updates.commute_mode = null;
  } else if (commute) {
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
  if (Object.hasOwn(answers, 'day_to_day_note')) {
    const withoutLegacyVibeNote = replacePrefixedNote(
      updates.free_text_notes ?? profile.free_text_notes,
      'Day-to-day note: ',
      '',
    );
    updates.free_text_notes = replacePrefixedNote(
      withoutLegacyVibeNote,
      'Vibe note: ',
      answers.day_to_day_note,
    );
  }
  if (answers.household && typeof answers.household === 'object') {
    const sharing = Boolean(answers.household.sharing);
    const totalPeople = sharing ? Math.max(2, Math.min(8, Number(answers.household.totalPeople) || 2)) : 1;
    updates.household = {
      ...(profile.household ?? {}),
      total_people: totalPeople,
      roommates: Math.max(0, totalPeople - 1),
      split_method: sharing ? 'equal' : null,
      user_share_percent: sharing ? Math.round(10000 / totalPeople) / 100 : 100,
    };
  }
  if (comfortableBudget) {
    structured = upsertById(structured, {
      id: 'comfortable_monthly_budget',
      field: 'monthly_rent',
      kind: 'requirement',
      strength: 'preference',
      desired_value: comfortableBudget,
      label: 'Comfortable monthly cost',
      exceptions: [],
      source: 'profile',
      evidence_text: `Comfortable around $${comfortableBudget.toLocaleString('en-US')} per month.`,
    });
  } else {
    structured = removeById(structured, 'comfortable_monthly_budget');
  }

  structured = removeById(structured, 'commute_target');
  if (commuteAnswer?.skip === true) {
    structured = upsertById(structured, {
      id: 'commute_skipped',
      field: 'commute',
      kind: 'preference',
      strength: 'preference',
      desired_value: 'none',
      label: 'No regular commute',
      exceptions: [],
      source: 'priority_setup',
      evidence_text: 'No regular commute selected.',
    });
  } else {
    structured = removeById(structured, 'commute_skipped');
  }
  if (hasHomeAnswer) {
    structured = structured.filter((item) => !['wizard_ac', 'wizard_laundry'].includes(item.id));
  }
  const activeMustHaves = hasHomeAnswer ? mustHaves : profile.must_haves ?? [];
  const activeAvoidConditions = hasHomeAnswer ? avoidConditions : profile.avoid_conditions ?? [];
  const wantsAC = includesText(activeMustHaves, /air conditioning|\bac\b/i);
  if (wantsAC) {
    const evidenceText = activeMustHaves.filter((item) => /air conditioning|\bac\b/i.test(item)).join('; ');
    structured = upsertById(structured, requirement({
      id: 'wizard_ac',
      field: 'air_conditioning',
      desiredValue: true,
      label: 'AC',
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

  const spaceAnswer = answers.space && typeof answers.space === 'object' ? answers.space : null;
  const activePriorities = updates.priorities ?? profile.priorities ?? [];
  const retainedCorePriorities = activePriorities.filter((item) => (
    !['monthly_affordability', 'movein_affordability', 'commute', 'space', 'day_to_day'].includes(item.dimension)
    && (!hasHomeAnswer || item.source !== 'home_priority_setup')
  ));
  const homeSetupRatings = homeAnswer
    ? normalizeHomePreferences(homeAnswer).ratings
    : {
        ...Object.fromEntries(mustHaves.map((label) => [label, 'must_have'])),
        ...Object.fromEntries(avoidConditions.map((label) => [label, 'must_avoid'])),
      };
  const homeSetupPriorities = hasHomeAnswer
    ? Object.entries(homeSetupRatings).map(([label, bucket]) => ({
        dimension: `Home: ${label}`,
        label,
        preference_bucket: bucket,
        weight: ['must_have', 'must_avoid'].includes(bucket) ? 4 : 2,
        source: 'home_priority_setup',
      }))
    : [];
  const corePriorities = [
    {
      dimension: 'monthly_affordability',
      weight: Number(budgetAnswer.importance ?? priorityWeight(profile, 'monthly_affordability')),
      source: 'priority_setup',
    },
    {
      dimension: 'movein_affordability',
      weight: Number(budgetAnswer.moveInImportance ?? budgetAnswer.importance ?? priorityWeight(profile, 'movein_affordability', priorityWeight(profile, 'monthly_affordability'))),
      source: 'priority_setup',
    },
    {
      dimension: 'space',
      weight: Number(spaceAnswer?.importance ?? priorityWeight(profile, 'space')),
      source: 'priority_setup',
    },
  ];
  if (commuteAnswer?.skip !== true && commute) {
    corePriorities.push({
      dimension: 'commute',
      weight: Number(commuteAnswer?.importance ?? priorityWeight(profile, 'commute')),
      source: 'priority_setup',
    });
  }
  if (answers.lifestyle && typeof answers.lifestyle === 'object') {
    corePriorities.push({
      dimension: 'day_to_day',
      weight: Number(answers.lifestyle.importance ?? priorityWeight(profile, 'day_to_day', 3)),
      source: 'priority_setup',
    });
  }
  updates.priorities = [...retainedCorePriorities, ...homeSetupPriorities, ...corePriorities];

  return updates;
}
