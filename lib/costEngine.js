// Deterministic cost estimation — no AI here. Money math should be traceable
// and repeatable, not generated text, so every line item's number comes from
// either the listing itself or a fixed, documented estimate rule.

export const UTILITY_ESTIMATES = {
  heat: { min: 40, max: 90 },
  hot_water: { min: 15, max: 30 },
  electricity: { min: 50, max: 90 },
  gas: { min: 20, max: 45 },
  water: { min: 20, max: 40 },
  internet: { min: 50, max: 75 },
};

const RENTERS_INSURANCE = { min: 12, max: 20 };
const PET_RENT_ESTIMATE = { min: 25, max: 50 };
const PET_ONE_TIME_FEE_ESTIMATE = { min: 200, max: 500 };

function isMissing(property, field) {
  return property.missing_fields?.includes(field);
}

function line(category, label, source, { min = null, max = null, notes = null } = {}) {
  return { category, label, source, amount_min: min, amount_max: max, notes };
}

export function computeMonthlyCosts(property) {
  const items = [];

  if (property.rent != null) {
    items.push(
      property.rent_is_estimate
        ? line('monthly', 'Rent', 'estimated', {
            min: property.rent,
            max: Math.round(property.rent * 1.15),
            notes: 'Listed as a "starting at" price — actual unit rent may run higher.',
          })
        : line('monthly', 'Rent', 'listed', { min: property.rent, max: property.rent })
    );
  } else {
    items.push(line('monthly', 'Rent', 'needs_confirmation'));
  }

  const overrides = property.utility_cost_overrides && typeof property.utility_cost_overrides === 'object'
    ? property.utility_cost_overrides
    : {};

  const utilityStatuses = property.utilities_included && typeof property.utilities_included === 'object'
    ? property.utilities_included
    : null;
  const hasUtilityEvidence = utilityStatuses
    && Object.keys(utilityStatuses).some((key) => key in UTILITY_ESTIMATES);
  if (hasUtilityEvidence) {
    for (const utility of Object.keys(UTILITY_ESTIMATES)) {
      const override = overrides[utility];
      if (utilityStatuses[utility] === true) {
        items.push(line('monthly', utilityLabel(utility), 'included', { min: 0, max: 0 }));
      } else if (typeof override === 'number') {
        items.push(line('monthly', utilityLabel(utility), 'listed', {
          min: override,
          max: override,
          notes: 'Your own estimate.',
        }));
      } else if (utilityStatuses[utility] === false) {
        items.push(
          line('monthly', utilityLabel(utility), 'estimated', {
            min: UTILITY_ESTIMATES[utility].min,
            max: UTILITY_ESTIMATES[utility].max,
            notes: 'Listing says tenant-paid — regional estimate. Editable in Cost Comparison.',
          })
        );
      } else {
        items.push(line('monthly', utilityLabel(utility), 'needs_confirmation', {
          notes: 'The listing does not say whether this utility is included or tenant-paid.',
        }));
      }
    }
  } else {
    items.push(line('monthly', 'Utilities', 'needs_confirmation', {
      notes: 'Not specified by the listing. This is not included in the total — it does not mean the cost is $0.',
    }));
  }

  items.push(line('monthly', 'Renters insurance', 'estimated', {
    min: RENTERS_INSURANCE.min,
    max: RENTERS_INSURANCE.max,
    notes: 'Typical estimate, not landlord-specific.',
  }));

  if (property.required_fees_status === 'unconfirmed') {
    items.push(line('monthly', 'Other required recurring fees', 'needs_confirmation', {
      notes: 'The listing says required fees may apply, but does not give the amount.',
    }));
  }

  return items;
}

export function computeMoveInCosts(property) {
  const items = [];

  if (property.rent != null) {
    items.push(line('movein', "First month's rent", property.rent_is_estimate ? 'estimated' : 'listed', {
      min: property.rent, max: property.rent,
    }));
  }

  const ruleBasedDeposit = property.deposit_rule?.type === 'months_of_rent'
    && property.rent != null
    && Number.isFinite(Number(property.deposit_rule.multiplier))
    ? Number(property.rent) * Number(property.deposit_rule.multiplier)
    : null;
  const depositAmount = property.deposit_amount ?? ruleBasedDeposit;
  if (depositAmount != null) {
    items.push(line('movein', 'Security deposit', 'listed', {
      min: depositAmount,
      max: depositAmount,
      notes: ruleBasedDeposit != null
        ? `${property.deposit_rule.multiplier} month${Number(property.deposit_rule.multiplier) === 1 ? '' : 's'} of rent.`
        : null,
    }));
  } else if (isMissing(property, 'deposit_amount')) {
    items.push(line('movein', 'Security deposit', 'needs_confirmation'));
  }

  if (property.broker_fee != null) {
    items.push(line('movein', 'Broker fee', 'listed', { min: property.broker_fee, max: property.broker_fee }));
  } else if (isMissing(property, 'broker_fee')) {
    items.push(line('movein', 'Broker fee', 'needs_confirmation'));
  }

  if (property.application_fee != null) {
    items.push(line('movein', 'Application fee', 'listed', {
      min: property.application_fee, max: property.application_fee,
      notes: property.application_fee_basis === 'per_applicant'
        ? 'Per applicant; the household total depends on how many people apply.'
        : null,
    }));
  } else if (isMissing(property, 'application_fee')) {
    items.push(line('movein', 'Application fee', 'needs_confirmation'));
  }

  if (property.other_movein_fees && typeof property.other_movein_fees === 'object') {
    for (const [label, amount] of Object.entries(property.other_movein_fees)) {
      items.push(line('movein', label, 'listed', { min: amount, max: amount }));
    }
  }

  return items;
}

// Needs-based additions layered on top once we know the user's pet/parking needs.
export function computeNeedsBasedCosts(property, profile) {
  const monthly = [];
  const movein = [];

  if (profile?.needs_parking) {
    const info = (property.parking_info || '').toLowerCase();
    if (!property.parking_info) {
      monthly.push(line('monthly', 'Parking', 'needs_confirmation', {
        notes: 'Parking availability/cost not specified.',
      }));
    } else if (info.includes('included') || info.includes('free')) {
      monthly.push(line('monthly', 'Parking', 'included', { min: 0, max: 0 }));
    } else if (info.includes('no parking') || info.includes('not available')) {
      monthly.push(line('monthly', 'Parking (off-site, based on your need)', 'needs_confirmation', {
        notes: 'This property may not offer on-site parking — a nearby paid lot may be needed.',
      }));
    } else {
      monthly.push(line('monthly', 'Parking', 'needs_confirmation', {
        notes: `Listed as: "${property.parking_info}" — cost not confirmed.`,
      }));
    }
  }

  if (profile?.has_pet) {
    const policy = (property.pet_policy || '').toLowerCase();
    if (policy.includes('no pets') || policy.includes('not allowed')) {
      // Handled as a must-have failure, not a cost line.
    } else if (property.pet_policy) {
      monthly.push(line('monthly', 'Pet rent (based on your need)', 'based_on_needs', {
        min: PET_RENT_ESTIMATE.min, max: PET_RENT_ESTIMATE.max,
      }));
      movein.push(line('movein', 'One-time pet fee (based on your need)', 'based_on_needs', {
        min: PET_ONE_TIME_FEE_ESTIMATE.min, max: PET_ONE_TIME_FEE_ESTIMATE.max,
      }));
    } else {
      monthly.push(line('monthly', 'Pet rent (based on your need)', 'needs_confirmation', {
        notes: 'Pet policy not specified by the listing.',
      }));
    }
  }

  return { monthly, movein };
}

export function computeAllCostLineItems(property, profile) {
  const needsBased = computeNeedsBasedCosts(property, profile);
  return [
    ...computeMonthlyCosts(property),
    ...computeMoveInCosts(property),
    ...needsBased.monthly,
    ...needsBased.movein,
  ];
}

// A partially generated comparison can have a property row but no persisted
// cost rows yet. Never turn that absence into "$0" when the listing itself
// has a rent value; rebuild the deterministic lines for display instead.
export function costLineItemsWithFallback(property, profile, storedItems = []) {
  const hasKnownMonthlyCost = storedItems.some((item) => (
    item.category === 'monthly'
    && (Number(item.amount_min) > 0 || Number(item.amount_max) > 0)
  ));
  const structuredUtilities = property?.utilities_included && typeof property.utilities_included === 'object'
    ? property.utilities_included
    : null;
  const hasStructuredUtilityEvidence = structuredUtilities
    && Object.keys(structuredUtilities).some((key) => key in UTILITY_ESTIMATES);
  const hasGenericUnknownUtilities = storedItems.some((item) => (
    item.category === 'monthly'
    && item.source === 'needs_confirmation'
    && /^utilities$/i.test(String(item.label ?? '').trim())
  ));
  if (hasKnownMonthlyCost && !(hasStructuredUtilityEvidence && hasGenericUnknownUtilities)) return storedItems;
  if (property?.rent == null) return storedItems;
  return computeAllCostLineItems(property, profile);
}

export function isUtilityCostItem(item) {
  return item?.category === 'monthly'
    && /utilit|heat|hot water|water|electric|gas|internet/i.test(item.label ?? '');
}

export function utilityCostBreakdown(items, share = 1) {
  const matched = (items ?? []).filter(isUtilityCostItem);
  const included = matched.filter((item) => item.source === 'included');
  const paid = matched.filter((item) => !['included', 'needs_confirmation'].includes(item.source));
  const total = (key) => paid.reduce((sum, item) => (
    sum + Number(item[key] ?? item.amount_min ?? 0) * (isSharedHousingCost(item) ? share : 1)
  ), 0);
  return {
    includedLabels: included.map((item) => item.label),
    hasUnknown: matched.some((item) => item.source === 'needs_confirmation'),
    hasPaid: paid.length > 0,
    paidMin: total('amount_min'),
    paidMax: total('amount_max'),
  };
}

function shareRatio(profile) {
  const household = profile?.household;
  if (household?.split_method !== 'equal') return 1;
  const people = Number(household.total_people);
  if (!Number.isFinite(people) || people < 2) return 1;
  const explicit = Number(household.user_share_percent);
  return Number.isFinite(explicit) && explicit > 0 && explicit <= 100 ? explicit / 100 : 1 / people;
}

export function isSharedHousingCost(item) {
  const label = String(item?.label ?? '').toLowerCase();
  if (item?.category === 'monthly') {
    return (/\brent\b|utilit|heat|hot water|water|electric|gas|internet/.test(label) && !/insurance|pet|parking/.test(label));
  }
  if (item?.category === 'movein') {
    return /first month|security deposit|broker fee/.test(label);
  }
  return false;
}

export function costShareRatio(profile) {
  return shareRatio(profile);
}

// When a listing doesn't say who pays a utility, assume the renter does.
// A generic "Utilities: not specified" line is filled with the utilities
// NYC renters most often pay themselves (electric, cooking gas, internet);
// heat and hot water are usually building-paid.
const GENERIC_UNKNOWN_UTILITIES = ['electricity', 'gas', 'internet'];

function utilityKeyForLabel(label) {
  const clean = String(label ?? '').trim().toLowerCase();
  return Object.keys(UTILITY_ESTIMATES).find((key) => utilityLabel(key).toLowerCase() === clean) ?? null;
}

function unknownMonthlyFill(item) {
  if (item.category !== 'monthly' || item.source !== 'needs_confirmation') return null;
  if (/^utilities$/i.test(String(item.label ?? '').trim())) {
    return GENERIC_UNKNOWN_UTILITIES.reduce((range, key) => ({
      min: range.min + UTILITY_ESTIMATES[key].min,
      max: range.max + UTILITY_ESTIMATES[key].max,
    }), { min: 0, max: 0 });
  }
  const key = utilityKeyForLabel(item.label);
  return key ? UTILITY_ESTIMATES[key] : null;
}

// Apples-to-apples monthly cost for ranking. The plain min/max totals leave
// unknown costs out, which makes a listing that hides its utilities look
// cheaper than one that honestly lists them. Here unknown utilities are
// filled with the same regional estimate for every listing, and the midpoint
// of each range is used so a "starting at" rent isn't judged by its worst case.
export function comparableMonthlyCost(lineItems = [], profile = null) {
  const ratio = shareRatio(profile);
  let min = 0;
  let max = 0;
  let estimatedUnknown = 0;
  const filledLabels = [];
  for (const item of lineItems) {
    if (item.category !== 'monthly') continue;
    const share = isSharedHousingCost(item) ? ratio : 1;
    const fill = unknownMonthlyFill(item);
    if (fill) {
      min += fill.min * share;
      max += fill.max * share;
      estimatedUnknown += ((fill.min + fill.max) / 2) * share;
      filledLabels.push(item.label);
      continue;
    }
    const low = Number(item.amount_min ?? item.amount_max ?? 0) || 0;
    const high = Number(item.amount_max ?? item.amount_min ?? 0) || 0;
    min += low * share;
    max += high * share;
  }
  return {
    min: Math.round(min),
    max: Math.round(max),
    mid: Math.round((min + max) / 2),
    estimatedUnknown: Math.round(estimatedUnknown),
    filledLabels,
  };
}

export function summarizeCosts(lineItems, profile = null) {
  const monthly = lineItems.filter((i) => i.category === 'monthly');
  const movein = lineItems.filter((i) => i.category === 'movein');
  const sum = (items, key) => items.reduce((total, i) => total + (i[key] ?? 0), 0);
  const ratio = shareRatio(profile);
  const sharedSum = (items, key) => items.reduce((total, item) => (
    total + (item[key] ?? 0) * (isSharedHousingCost(item) ? ratio : 1)
  ), 0);
  const comparable = comparableMonthlyCost(lineItems, profile);
  const totals = {
    monthlyMin: sharedSum(monthly, 'amount_min'),
    monthlyMax: sharedSum(monthly, 'amount_max'),
    moveInMin: sharedSum(movein, 'amount_min'),
    moveInMax: sharedSum(movein, 'amount_max'),
    comparableMonthlyMin: comparable.min,
    comparableMonthlyMax: comparable.max,
    comparableMonthly: comparable.mid,
    estimatedUnknownMonthly: comparable.estimatedUnknown,
    unresolvedCount: lineItems.filter((i) => i.source === 'needs_confirmation').length,
  };
  if (ratio < 1) {
    return {
      ...totals,
      totalMonthlyMin: sum(monthly, 'amount_min'),
      totalMonthlyMax: sum(monthly, 'amount_max'),
      totalMoveInMin: sum(movein, 'amount_min'),
      totalMoveInMax: sum(movein, 'amount_max'),
      hasCostShare: true,
      sharePercent: Math.round(ratio * 10000) / 100,
      totalPeople: Number(profile.household.total_people),
    };
  }
  return totals;
}

function utilityLabel(key) {
  return key.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}
