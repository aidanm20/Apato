import { labelForDimension, SCORING_VERSION } from '@/lib/priorityFit';

const ICON_BY_KEY = {
  monthly_affordability: 'dollar',
  movein_affordability: 'wallet',
  commute: 'transit',
  space: 'home',
  day_to_day: 'heart',
};

function number(value) {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function optionLabel(property, index) {
  return String(property?.label ?? String.fromCharCode(65 + index)).replace(/^Option\s+/i, '') || String.fromCharCode(65 + index);
}

function dimensions(score) {
  return score?.dimension_scores ?? score?.dims ?? {};
}

function rankingFor(properties, scoresByPropertyId) {
  return properties
    .map((property, index) => {
      const score = scoresByPropertyId[property.id] ?? {};
      const modifiers = score.score_modifiers ?? [];
      return {
        propertyId: property.id,
        label: optionLabel(property, index),
        score: number(score.overall_score),
        finalScore: number(score.overall_score),
        baseScore: number(score.base_score) ?? number(score.overall_score),
        appliedPenalty: modifiers.reduce((sum, item) => sum + (number(item.applied_amount) ?? 0), 0),
        nominalPenalty: modifiers.reduce((sum, item) => sum + (number(item.nominal_amount) ?? 0), 0),
        requirementStatus: score.requirement_status ?? 'clear',
      };
    })
    .sort((left, right) => (right.score ?? -Infinity) - (left.score ?? -Infinity))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

function tieInfo(ranking) {
  const top = ranking[0];
  if (!top || top.score == null) return { tieGroup: [], isTopTie: false, crownByPropertyId: {} };
  const tieGroup = ranking.filter((entry) => entry.score != null && top.score - entry.score <= 3).map((entry) => entry.propertyId);
  const isTopTie = tieGroup.length > 1;
  const crownByPropertyId = {};
  if (!isTopTie) {
    crownByPropertyId[top.propertyId] = 'gold';
    if (ranking[1]?.propertyId) crownByPropertyId[ranking[1].propertyId] = 'silver';
  }
  return { tieGroup, isTopTie, crownByPropertyId };
}

function dimensionRows(properties, scoresByPropertyId) {
  const keys = [...new Set(properties.flatMap((property) => Object.keys(dimensions(scoresByPropertyId[property.id]))))];
  return keys.map((key) => {
    const scoresByProperty = {};
    const impactsByProperty = {};
    const rawValuesByProperty = {};
    const displayValuesByPropertyId = {};
    const sourcesByProperty = {};
    let weight = 0;
    let included = true;
    let reason = null;
    let label = null;
    for (const property of properties) {
      const dim = dimensions(scoresByPropertyId[property.id])[key];
      scoresByProperty[property.id] = number(dim?.score);
      impactsByProperty[property.id] = number(dim?.impact) ?? 0;
      rawValuesByProperty[property.id] = dim?.raw_value ?? null;
      displayValuesByPropertyId[property.id] = dim?.display_value ?? 'Unknown';
      sourcesByProperty[property.id] = dim?.source ?? null;
      weight = Math.max(weight, number(dim?.weight) ?? 0);
      label ??= dim?.label ?? labelForDimension(key, dimensions(scoresByPropertyId[property.id]));
      if (!dim?.included) {
        included = false;
        reason ??= dim?.exclusion_reason ?? 'Missing reliable data';
      }
    }
    const values = Object.values(scoresByProperty).filter((value) => value != null);
    const best = values.length === properties.length ? Math.max(...values) : null;
    const winnerIds = best == null ? [] : properties.filter((property) => Math.abs(scoresByProperty[property.id] - best) <= 3).map((property) => property.id);
    const aboutEven = included && values.length === properties.length && Math.max(...values) - Math.min(...values) <= 3;
    return {
      id: key,
      label,
      icon: ICON_BY_KEY[key] ?? (key.startsWith('home_') ? 'home' : 'match'),
      weight,
      included,
      exclusionReason: reason,
      scoresByPropertyId: scoresByProperty,
      impactsByPropertyId: impactsByProperty,
      rawValuesByPropertyId: rawValuesByProperty,
      valuesByPropertyId: displayValuesByPropertyId,
      sourcesByPropertyId: sourcesByProperty,
      winnerIds: aboutEven ? properties.map((property) => property.id) : winnerIds,
      status: !included ? 'unknown' : aboutEven ? 'tie' : winnerIds.length > 1 ? 'shared' : 'winner',
      maxAbsoluteImpact: Math.max(0, ...Object.values(impactsByProperty).map(Math.abs)),
      evidenceId: `dimension:${key}`,
    };
  });
}

function withoutDuplicateTransit(rows) {
  if (!rows.some((row) => row.id === 'commute')) return rows;
  return rows.filter((row) => {
    if (!row.id.startsWith('amenity_')) return true;
    const identity = `${row.id} ${row.label ?? ''}`.toLowerCase();
    return !/transit|subway|train/.test(identity);
  });
}

function penaltyRows(properties, scoresByPropertyId, status) {
  return properties.flatMap((property, index) => (scoresByPropertyId[property.id]?.score_modifiers ?? [])
    .filter((item) => item.status === status)
    .map((item) => ({ ...item, propertyId: property.id, optionLabel: optionLabel(property, index), evidenceId: `modifier:${property.id}:${item.requirement_id}` })));
}

function requirementPhrase(label) {
  const phrases = {
    'Air conditioning': 'air conditioning',
    AC: 'air conditioning',
    Dishwasher: 'a dishwasher',
    'Elevator building': 'an elevator',
    Elevator: 'an elevator',
    'Doorman / secure entry': 'secure entry',
    'In-unit laundry': 'in-unit laundry',
    'Outdoor space': 'outdoor space',
    'Bright natural light': 'bright natural light',
  };
  return phrases[label] ?? String(label).toLowerCase();
}

function naturalList(items) {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} or ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, or ${items.at(-1)}`;
}

function prioritizeUncertainties({ properties, ranking, tieGroup, isTopTie, excludedDimensions, conditionalRequirements }) {
  const topIds = new Set(isTopTie ? tieGroup : ranking[0]?.propertyId ? [ranking[0].propertyId] : []);
  const requirementsById = conditionalRequirements.reduce((groups, item) => {
    (groups[item.requirement_id] ??= []).push(item);
    return groups;
  }, {});
  const uniqueRequirementCandidates = conditionalRequirements
    .filter((item) => topIds.has(item.propertyId))
    .filter((item) => requirementsById[item.requirement_id].length < properties.length)
    .map((item) => ({
      id: item.evidenceId,
      kind: 'requirement',
      propertyId: item.propertyId,
      title: `${item.optionLabel} · ${item.label}`,
      label: item.label,
      body: item.evidence || 'This firm requirement still needs confirmation.',
      potentialImpact: item.type === 'dealbreaker' ? 30 : 20,
      source: item,
    }))
    .sort((left, right) => right.potentialImpact - left.potentialImpact);
  const commonRequirements = Object.values(requirementsById)
    .filter((items) => items.length === properties.length)
    .map((items) => items[0]);
  const commonRequirementCandidate = commonRequirements.length ? {
    id: 'requirements:common',
    kind: 'requirement_group',
    propertyId: null,
    title: 'Your must-haves aren’t confirmed yet',
    label: commonRequirements.map((item) => item.preference_label ?? item.label).join(', '),
    body: `None of the listings confirms ${naturalList(commonRequirements.map((item) => requirementPhrase(item.preference_label ?? item.label)))}.`,
    potentialImpact: Math.max(...commonRequirements.map((item) => item.type === 'dealbreaker' ? 30 : 20)),
    source: commonRequirements,
  } : null;
  const requirementCandidates = [
    ...(commonRequirementCandidate ? [commonRequirementCandidate] : []),
    ...uniqueRequirementCandidates,
  ];

  const importantDimensionIds = new Set(['monthly_affordability', 'movein_affordability', 'commute', 'day_to_day']);
  const dimensionCandidates = excludedDimensions
    .filter((row) => importantDimensionIds.has(row.id) && row.weight >= 3)
    .map((row) => ({
      id: `dimension:${row.id}`,
      kind: 'dimension',
      propertyId: null,
      title: row.label,
      label: row.label,
      body: `${row.label} could change the comparison, but at least one option is still missing reliable data.`,
      potentialImpact: row.weight * 5,
      source: row,
    }))
    .sort((left, right) => right.potentialImpact - left.potentialImpact)
    .slice(0, 2);

  const keyUncertainties = [...requirementCandidates, ...dimensionCandidates]
    .sort((left, right) => right.potentialImpact - left.potentialImpact)
    .slice(0, 3);
  const selectedIds = new Set(keyUncertainties.map((item) => item.id));
  const all = [
    ...conditionalRequirements.map((item) => ({ id: item.evidenceId, kind: 'requirement', propertyId: item.propertyId, title: `${item.optionLabel} · ${item.label}`, label: item.label, body: item.evidence, source: item })),
    ...excludedDimensions.map((row) => ({ id: `dimension:${row.id}`, kind: 'dimension', propertyId: null, title: row.label, label: row.label, body: row.exclusionReason, source: row })),
  ];
  return { keyUncertainties, otherUncertainties: all.filter((item) => !selectedIds.has(item.id)) };
}

function rawDifference(row) {
  const values = Object.entries(row?.rawValuesByPropertyId ?? {})
    .map(([propertyId, value]) => ({ propertyId, value: number(value) }))
    .filter((item) => item.value != null)
    .sort((left, right) => left.value - right.value);
  return values.length > 1 ? { winner: values[0], delta: values[1].value - values[0].value } : null;
}

function deterministicTake(insights) {
  if (!insights.ranking.length) return { headline: 'There isn’t enough information yet.', sentences: [], source: 'deterministic' };
  if (insights.isTopTie) {
    return {
      headline: 'Too close to call',
      sentences: [{ text: 'The leading options are within three points, so there is no single winner yet.', evidence_ids: ['overall:ranking'] }],
      source: 'deterministic',
    };
  }
  const top = insights.ranking[0];
  const driver = insights.biggestScoreDrivers.find((row) => row.winnerIds.includes(top.propertyId));
  const sentence = driver
    ? `${top.label} leads most clearly on ${driver.label.toLowerCase()}.`
    : `${top.label} has the strongest final fit after all score modifiers.`;
  return { headline: `${top.label} has the edge.`, sentences: [{ text: sentence, evidence_ids: [driver?.evidenceId ?? 'overall:ranking'] }], source: 'deterministic' };
}

export function buildDeterministicTake(insights) {
  return deterministicTake(insights);
}

export function buildResultsInsights({ properties = [], scoresByPropertyId = {}, costLineItemsByPropertyId = {} }) {
  const ranking = rankingFor(properties, scoresByPropertyId);
  const tie = tieInfo(ranking);
  // Version 5 scores could contain both Commute and a Transit amenity sourced
  // from the same priority. Keep only Commute while those saved scores upgrade.
  const allDimensions = withoutDuplicateTransit(dimensionRows(properties, scoresByPropertyId));
  const activeDimensions = allDimensions.filter((row) => row.included);
  const excludedDimensions = allDimensions.filter((row) => !row.included);
  const sortedDrivers = [...activeDimensions].sort((left, right) => right.maxAbsoluteImpact - left.maxAbsoluteImpact || right.weight - left.weight);
  const dayToDay = sortedDrivers.find((row) => row.id === 'day_to_day');
  const primary = [...(dayToDay ? [dayToDay] : []), ...sortedDrivers.filter((row) => row.id !== 'day_to_day').slice(0, 5)];
  const primaryIds = new Set(primary.map((row) => row.id));
  const majorPenalties = penaltyRows(properties, scoresByPropertyId, 'conflicts');
  const conditionalRequirements = penaltyRows(properties, scoresByPropertyId, 'unknown');
  const uncertaintyGroups = prioritizeUncertainties({ properties, ranking, ...tie, excludedDimensions, conditionalRequirements });
  const monthly = activeDimensions.find((row) => row.id === 'monthly_affordability');
  const commute = activeDimensions.find((row) => row.id === 'commute');
  const monthlyRaw = rawDifference(monthly);
  const commuteRaw = rawDifference(commute);
  const propertyById = Object.fromEntries(properties.map((property, index) => [property.id, optionLabel(property, index)]));
  const tradeoff = monthly?.winnerIds.length === 1 && commute?.winnerIds.length === 1
    && monthly.winnerIds[0] !== commute.winnerIds[0] && monthlyRaw && commuteRaw
    ? {
        id: 'monthly_rent_vs_commute',
        cheaperPropertyId: monthly.winnerIds[0],
        cheaperLabel: propertyById[monthly.winnerIds[0]],
        commutePropertyId: commute.winnerIds[0],
        commuteLabel: propertyById[commute.winnerIds[0]],
        monthlyDifference: monthlyRaw.delta,
        commuteDifference: commuteRaw.delta,
      }
    : null;
  const monthlyWaiting = excludedDimensions.find((row) => row.id === 'monthly_affordability');
  const unresolvedUtilityPropertyId = properties.find((property) => (
    (costLineItemsByPropertyId[property.id] ?? []).some((item) => (
      item.category === 'monthly'
      && item.source === 'needs_confirmation'
      && !/^(?:listed\s+)?rent$|monthly rent/i.test(item.label ?? '')
    ))
  ))?.id;
  const utilityPropertyId = unresolvedUtilityPropertyId
    ?? (monthlyWaiting && properties.find((property) => number(monthlyWaiting.scoresByPropertyId[property.id]) == null)?.id);
  const monthlyWeight = monthly?.weight ?? monthlyWaiting?.weight ?? 0;
  const commuteWeight = commute?.weight ?? 0;
  const flipDrivers = [
    ...(utilityPropertyId ? [{ id: 'unknown_monthly_costs', type: 'utilities', title: 'Utilities and recurring fees', body: 'Confirm the remaining monthly costs to restore a precise affordability comparison.', propertyId: utilityPropertyId, potentialImpact: monthlyWeight * 5 }] : []),
    ...(tradeoff ? [{ id: tradeoff.id, type: 'tradeoff', title: 'Monthly cost or commute?', body: `${tradeoff.cheaperLabel} saves about $${Math.round(tradeoff.monthlyDifference).toLocaleString('en-US')}/mo; ${tradeoff.commuteLabel} saves about ${Math.round(tradeoff.commuteDifference)} min each way.`, tradeoff, potentialImpact: Math.max(monthlyWeight, commuteWeight) * 4 }] : []),
  ];
  const confirmationUncertainties = uncertaintyGroups.keyUncertainties
    .filter((item) => !(item.id === 'dimension:monthly_affordability' && utilityPropertyId));
  const confirmationCards = [...confirmationUncertainties, ...flipDrivers]
    .sort((left, right) => (right.potentialImpact ?? 0) - (left.potentialImpact ?? 0))
    .slice(0, 2);
  const scoreEquations = Object.fromEntries(ranking.map((entry) => [entry.propertyId, entry]));
  const insights = {
    scoringVersion: SCORING_VERSION,
    properties,
    ranking,
    ...tie,
    scoreEquations,
    majorPenalties,
    biggestScoreDrivers: primary,
    otherScoredPriorities: sortedDrivers.filter((row) => !primaryIds.has(row.id)),
    activeDimensions,
    excludedDimensions,
    waitingOnVerification: { dimensions: excludedDimensions, requirements: conditionalRequirements },
    ...uncertaintyGroups,
    requirementStatusByPropertyId: Object.fromEntries(ranking.map((entry) => [entry.propertyId, entry.requirementStatus])),
    // Compatibility for existing result components while they migrate to the richer rows.
    matchups: primary,
    evidence: [
      { id: 'overall:ranking', type: 'ranking', value: ranking, tieGroup: tie.tieGroup },
      ...primary.map((row) => ({ id: row.evidenceId, type: 'dimension', label: row.label, scores: row.scoresByPropertyId, impacts: row.impactsByPropertyId })),
      ...majorPenalties.map((item) => ({ id: item.evidenceId, type: 'modifier', value: item })),
    ],
    flipDrivers,
    confirmationCards,
    tradeoff,
    costInsight: null,
  };
  return { ...insights, takeFacts: insights.evidence, deterministicTake: deterministicTake(insights) };
}

export function resultsVersion(scoresByPropertyId = {}) {
  const versions = Object.values(scoresByPropertyId).map((score) => `${score?.scoring_version ?? 1}:${score?.computed_at ?? ''}`).sort();
  return versions.at(-1) ?? 'unversioned';
}
