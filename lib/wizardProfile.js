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
    || profile?.pairwise_preferences?.length,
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

export function updatesFromWizardAnswers(answers = {}, profile = {}) {
  const mustHaves = cleanList(answers.must_haves);
  const avoidConditions = cleanList(answers.dealbreakers);
  const budgetAnswer = answers.budget && typeof answers.budget === 'object'
    ? answers.budget
    : { amount: answers.budget, context: '' };
  const updates = {
    must_haves: mustHaves,
    avoid_conditions: avoidConditions,
    needs_parking: includesText(mustHaves, /parking/i),
  };
  const budget = budgetCeiling(budgetAnswer.amount);
  const budgetContext = String(budgetAnswer.context ?? '').trim();
  const commute = String(answers.commute ?? '').trim();
  if (budget) updates.monthly_budget = budget;
  if (budgetContext) {
    const note = `Monthly housing budget context: ${budgetContext}`;
    const existing = String(profile.free_text_notes ?? '').trim();
    updates.free_text_notes = existing.includes(note) ? existing : [existing, note].filter(Boolean).join('\n');
  }
  if (commute) updates.commute_destination_address = commute;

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
  const wantsElevator = includesText(mustHaves, /elevator/i);
  const avoidsWalkUp = includesText(avoidConditions, /walk-up|no elevator/i);
  if (wantsElevator || avoidsWalkUp) {
    const evidenceText = [...mustHaves, ...avoidConditions]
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

  const wantsInUnitLaundry = includesText(mustHaves, /in-unit laundry|in unit laundry/i);
  const avoidsSharedLaundry = includesText(avoidConditions, /shared laundry/i);
  if (wantsInUnitLaundry) {
    structured = upsertById(structured, requirement({
      id: 'wizard_laundry',
      field: 'laundry',
      desiredValue: 'in_unit',
      label: 'In-unit laundry',
      evidenceText: mustHaves.find((item) => /in-unit laundry|in unit laundry/i.test(item)),
    }));
  } else if (avoidsSharedLaundry) {
    structured = upsertById(structured, requirement({
      id: 'wizard_laundry',
      field: 'laundry',
      kind: 'dealbreaker',
      prohibitedValues: ['shared'],
      label: 'Shared laundry',
      evidenceText: avoidConditions.find((item) => /shared laundry/i.test(item)),
    }));
  }
  updates.structured_requirements = structured;

  return updates;
}
