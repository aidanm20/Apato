const CORE_LABELS = {
  monthly: 'Monthly cost',
  commute: 'Commute',
  movein: 'Move-in cost',
  space: 'Space',
  day_to_day: 'Day-to-day',
  pet_fit: 'Pet fit',
  parking_fit: 'Parking',
  laundry_fit: 'Laundry',
  ac_fit: 'AC',
};

const ICON_BY_ID = {
  monthly: 'dollar',
  commute: 'transit',
  movein: 'wallet',
  space: 'home',
  day_to_day: 'heart',
  pet_fit: 'heart',
  parking_fit: 'home',
  laundry_fit: 'laundry',
  ac_fit: 'home',
};

function number(value) {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function optionLabel(property, index) {
  const raw = String(property?.label ?? String.fromCharCode(65 + index));
  return raw.replace(/^Option\s+/i, '') || String.fromCharCode(65 + index);
}

function durationOf(commute) {
  return number(commute?.duration_minutes ?? commute?.durationMinutes);
}

function reliableCommute(commute, profile) {
  const duration = durationOf(commute);
  if (duration == null) return null;
  if (profile?.commute_mode !== 'transit') return duration;
  return commute?.mode === 'transit_google' || commute?.provider === 'google_routes' ? duration : null;
}

function money(value) {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

function hasMonthlyUnknown(items = []) {
  return items.some((item) => item.category === 'monthly' && item.source === 'needs_confirmation');
}

function hasUnknownRent(items = []) {
  return items.some((item) => item.category === 'monthly'
    && item.source === 'needs_confirmation'
    && /^(?:listed\s+)?rent$|monthly rent/i.test(item.label ?? ''));
}

function monthlyDisplay(summary, items) {
  const min = number(summary?.monthlyMin);
  const max = number(summary?.monthlyMax);
  if (min == null) return 'Unknown';
  if (hasMonthlyUnknown(items)) return `${money(min)}+`;
  if (max != null && Math.round(max) !== Math.round(min)) return `${money(min)}–${money(max)}`;
  return money(min);
}

function moveInDisplay(summary) {
  const min = number(summary?.moveInMin);
  const max = number(summary?.moveInMax);
  if (min == null) return 'Unknown';
  if (max != null && Math.round(max) !== Math.round(min)) return `${money(min)}–${money(max)}`;
  return money(min);
}

function matchup({ id, properties, rawValues, displayValues, direction, tolerance, weight = 0, label }) {
  const known = properties
    .map((property, index) => ({ id: property.id, value: number(rawValues[property.id]), index }))
    .filter((entry) => entry.value != null);
  if (known.length !== properties.length || known.length === 0) {
    return {
      id,
      label: label ?? CORE_LABELS[id] ?? id,
      icon: ICON_BY_ID[id] ?? 'match',
      status: 'unknown',
      winnerIds: [],
      valuesByPropertyId: displayValues,
      weight,
      delta: null,
      evidenceId: `matchup:${id}`,
    };
  }

  const values = known.map((entry) => entry.value);
  const best = direction === 'lower' ? Math.min(...values) : Math.max(...values);
  const winnerIds = known
    .filter((entry) => Math.abs(entry.value - best) < tolerance)
    .map((entry) => entry.id);
  const allClose = winnerIds.length === known.length;
  const sorted = [...known].sort((left, right) => direction === 'lower' ? left.value - right.value : right.value - left.value);
  const delta = sorted.length > 1 ? Math.abs(sorted[1].value - sorted[0].value) : null;
  return {
    id,
    label: label ?? CORE_LABELS[id] ?? id,
    icon: ICON_BY_ID[id] ?? 'match',
    status: allClose ? 'tie' : winnerIds.length > 1 ? 'shared' : 'winner',
    winnerIds,
    valuesByPropertyId: displayValues,
    weight,
    delta,
    evidenceId: `matchup:${id}`,
  };
}

function dimensionWeight(scoresByPropertyId, properties, key, fallback = 0) {
  return Math.max(fallback, ...properties.map((property) => (
    number(scoresByPropertyId?.[property.id]?.dimension_scores?.[key]?.weight) ?? fallback
  )));
}

function dayToDayAverage(score) {
  const evidence = score?.vibe_fit?.evidence ?? [];
  const values = evidence
    .filter((item) => item.role !== 'bonus' && item.score != null)
    .map((item) => Number(item.score));
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function winnerLabel(matchupRow, propertyById, indexById) {
  if (!matchupRow || matchupRow.status === 'unknown') return null;
  if (matchupRow.status === 'tie') return 'About even';
  return matchupRow.winnerIds
    .map((id) => optionLabel(propertyById[id], indexById[id]))
    .join(' & ');
}

function rankingFor(properties, scoresByPropertyId) {
  return [...properties]
    .sort((left, right) => (
      (number(scoresByPropertyId?.[right.id]?.overall_score) ?? -Infinity)
      - (number(scoresByPropertyId?.[left.id]?.overall_score) ?? -Infinity)
    ))
    .map((property, rank) => ({
      propertyId: property.id,
      label: optionLabel(property, properties.indexOf(property)),
      score: number(scoresByPropertyId?.[property.id]?.overall_score),
      rank: rank + 1,
    }));
}

function takeHeadline(ranking) {
  const first = ranking[0];
  const second = ranking[1];
  if (!first) return 'There isn’t enough information yet.';
  if (!second || first.score == null || second.score == null) return `${first.label} looks like the strongest fit.`;
  const difference = first.score - second.score;
  if (difference === 0) return 'Too close to call.';
  if (difference <= 3) return `${first.label} has a slight edge.`;
  return `${first.label} has the edge.`;
}

function matchupSentence(row, propertyById, indexById) {
  const winner = winnerLabel(row, propertyById, indexById);
  if (!winner || row.status === 'tie') return null;
  if (row.id === 'monthly' && row.delta != null) return `${winner} costs at least ${money(row.delta)} less per month`;
  if (row.id === 'commute' && row.delta != null) return `${winner} saves about ${Math.round(row.delta)} minutes each way`;
  if (row.id === 'movein' && row.delta != null) return `${winner} needs about ${money(row.delta)} less upfront`;
  if (row.id === 'space') return `${winner} has the space advantage`;
  if (row.id === 'day_to_day') return `${winner} has the stronger day-to-day fit`;
  return `${winner} leads on ${row.label.toLowerCase()}`;
}

export function buildDeterministicTake(insights) {
  const propertyById = Object.fromEntries(insights.properties.map((property) => [property.id, property]));
  const indexById = Object.fromEntries(insights.properties.map((property, index) => [property.id, index]));
  const contrasting = insights.matchups
    .filter((row) => row.status === 'winner' && row.winnerIds.length === 1)
    .slice(0, 3);
  const selected = [];
  for (const row of contrasting) {
    if (!selected.length || selected.some((item) => item.winnerIds[0] !== row.winnerIds[0])) selected.push(row);
    if (selected.length === 2) break;
  }
  if (!selected.length && contrasting[0]) selected.push(contrasting[0]);
  const facts = selected.map((row) => matchupSentence(row, propertyById, indexById)).filter(Boolean);
  const sentences = [];
  if (facts.length) {
    sentences.push({
      text: `${facts.join('; ')}.`,
      evidence_ids: selected.map((row) => row.evidenceId),
    });
  } else if (insights.ranking[0]) {
    sentences.push({
      text: 'The verified differences are small, so the choice comes down to your priorities.',
      evidence_ids: ['overall:ranking'],
    });
  }
  return {
    headline: takeHeadline(insights.ranking),
    sentences: sentences.slice(0, 2),
    source: 'deterministic',
  };
}

function costInsightFor(properties, summaries, itemsByPropertyId) {
  const ranked = properties
    .map((property, index) => ({
      propertyId: property.id,
      label: optionLabel(property, index),
      min: hasUnknownRent(itemsByPropertyId?.[property.id]) ? null : number(summaries?.[property.id]?.monthlyMin),
      max: number(summaries?.[property.id]?.monthlyMax),
      unknown: hasMonthlyUnknown(itemsByPropertyId?.[property.id]),
    }))
    .filter((entry) => entry.min != null)
    .sort((left, right) => left.min - right.min);
  const cheapest = ranked[0] ?? null;
  const next = ranked[1] ?? null;
  const monthlyDifference = cheapest && next ? Math.max(0, next.min - cheapest.min) : null;
  const rangesOverlap = Boolean(cheapest && next && !cheapest.unknown && !next.unknown
    && cheapest.max != null && next.max != null
    && Math.max(cheapest.min, next.min) <= Math.min(cheapest.max, next.max));
  return {
    cheapestPropertyId: cheapest?.propertyId ?? null,
    cheapestLabel: cheapest?.label ?? null,
    nextPropertyId: next?.propertyId ?? null,
    monthlyDifference,
    annualDifference: monthlyDifference == null ? null : monthlyDifference * 12,
    rangesOverlap,
    hasUnknowns: ranked.some((entry) => entry.unknown),
  };
}

export function buildResultsInsights({
  properties = [],
  profile = {},
  scoresByPropertyId = {},
  costLineItemsByPropertyId = {},
  costSummaryByPropertyId = {},
  commuteByPropertyId = {},
}) {
  const propertyById = Object.fromEntries(properties.map((property) => [property.id, property]));
  const indexById = Object.fromEntries(properties.map((property, index) => [property.id, index]));
  const monthlyRaw = {};
  const monthlyDisplayById = {};
  const commuteRaw = {};
  const commuteDisplay = {};
  const moveInRaw = {};
  const moveInDisplayById = {};
  const spaceRaw = {};
  const spaceDisplay = {};
  const dayRaw = {};
  const dayDisplay = {};

  for (const property of properties) {
    const summary = costSummaryByPropertyId[property.id];
    monthlyRaw[property.id] = hasUnknownRent(costLineItemsByPropertyId[property.id]) ? null : number(summary?.monthlyMin);
    monthlyDisplayById[property.id] = monthlyDisplay(summary, costLineItemsByPropertyId[property.id]);
    const commute = reliableCommute(commuteByPropertyId[property.id], profile);
    commuteRaw[property.id] = commute;
    commuteDisplay[property.id] = commute == null ? 'Unavailable' : `${Math.round(commute)} min`;
    moveInRaw[property.id] = number(summary?.moveInMin);
    moveInDisplayById[property.id] = moveInDisplay(summary);
    spaceRaw[property.id] = number(property.sqft);
    spaceDisplay[property.id] = property.sqft == null ? 'Unknown' : `${Math.round(property.sqft).toLocaleString('en-US')} sq ft`;
    dayRaw[property.id] = dayToDayAverage(scoresByPropertyId[property.id]);
    dayDisplay[property.id] = dayRaw[property.id] == null ? 'Not enough info' : `${Math.round(dayRaw[property.id])}/100`;
  }

  const core = [
    matchup({ id: 'monthly', properties, rawValues: monthlyRaw, displayValues: monthlyDisplayById, direction: 'lower', tolerance: 25, weight: dimensionWeight(scoresByPropertyId, properties, 'monthly_affordability', 3) }),
    matchup({ id: 'commute', properties, rawValues: commuteRaw, displayValues: commuteDisplay, direction: 'lower', tolerance: 5, weight: dimensionWeight(scoresByPropertyId, properties, 'commute', 3) }),
    matchup({ id: 'movein', properties, rawValues: moveInRaw, displayValues: moveInDisplayById, direction: 'lower', tolerance: 100, weight: dimensionWeight(scoresByPropertyId, properties, 'movein_affordability', 2) }),
    matchup({ id: 'space', properties, rawValues: spaceRaw, displayValues: spaceDisplay, direction: 'higher', tolerance: Math.max(1, ...Object.values(spaceRaw).filter((value) => value != null)) * 0.1, weight: dimensionWeight(scoresByPropertyId, properties, 'space', 2) }),
    matchup({ id: 'day_to_day', properties, rawValues: dayRaw, displayValues: dayDisplay, direction: 'higher', tolerance: 10, weight: 0.5 }),
  ];

  // Every non-core dimension that actually feeds a property's overall_score
  // (pet/parking/laundry/AC fit, plus each nearby-amenity category) —
  // derived from the scores themselves so a property can never win overall
  // for a reason that's invisible in this breakdown. See computePriorityFit
  // in lib/priorityFit.js for where these dimensions are scored.
  const CORE_DIMENSION_KEYS = new Set(['monthly_affordability', 'movein_affordability', 'commute', 'space']);
  const extraKeys = [...new Set(
    properties.flatMap((property) => Object.keys(scoresByPropertyId?.[property.id]?.dimension_scores ?? {})),
  )].filter((key) => !CORE_DIMENSION_KEYS.has(key));

  const extras = extraKeys.flatMap((key) => {
    const raw = {};
    const display = {};
    let label = null;
    for (const property of properties) {
      const dimension = scoresByPropertyId?.[property.id]?.dimension_scores?.[key];
      const value = number(dimension?.score);
      raw[property.id] = value;
      display[property.id] = value == null ? 'Unknown' : `${Math.round(value)}/100`;
      label = label ?? dimension?.label ?? null;
    }
    label = label ?? CORE_LABELS[key] ?? key.replace(/^amenity_/, '').replace(/_/g, ' ');
    const row = matchup({ id: key, properties, rawValues: raw, displayValues: display, direction: 'higher', tolerance: 5, weight: dimensionWeight(scoresByPropertyId, properties, key, 0), label });
    return row.status === 'winner' || row.status === 'shared' ? [row] : [];
  });

  const required = core.filter((row) => ['monthly', 'commute'].includes(row.id));
  const optional = [...core.filter((row) => !['monthly', 'commute'].includes(row.id)), ...extras]
    .sort((left, right) => right.weight - left.weight);
  // Always keep whichever optional row(s) explain the actual winner's
  // advantage, even if they'd otherwise be crowded out by the weight-based
  // cap below — a "Best fit" card should never show zero wins in this list.
  const topPropertyId = rankingFor(properties, scoresByPropertyId)[0]?.propertyId;
  const decisive = topPropertyId
    ? optional.filter((row) => row.status !== 'unknown' && row.winnerIds.includes(topPropertyId))
    : [];
  const rest = optional.filter((row) => !decisive.includes(row));
  const matchups = [...required, ...decisive, ...rest.slice(0, Math.max(0, 4 - decisive.length))]
    .sort((left, right) => right.weight - left.weight || left.label.localeCompare(right.label));
  const ranking = rankingFor(properties, scoresByPropertyId);
  const costInsight = costInsightFor(properties, costSummaryByPropertyId, costLineItemsByPropertyId);
  const monthly = matchups.find((row) => row.id === 'monthly');
  const commute = matchups.find((row) => row.id === 'commute');
  const tradeoff = monthly?.status === 'winner' && commute?.status === 'winner'
    && monthly.winnerIds[0] !== commute.winnerIds[0]
    ? {
        id: 'monthly_rent_vs_commute',
        cheaperPropertyId: monthly.winnerIds[0],
        cheaperLabel: optionLabel(propertyById[monthly.winnerIds[0]], indexById[monthly.winnerIds[0]]),
        commutePropertyId: commute.winnerIds[0],
        commuteLabel: optionLabel(propertyById[commute.winnerIds[0]], indexById[commute.winnerIds[0]]),
        monthlyDifference: monthly.delta,
        commuteDifference: commute.delta,
      }
    : null;

  const flipDrivers = [];
  if (costInsight.hasUnknowns && costInsight.cheapestLabel && costInsight.monthlyDifference != null) {
    flipDrivers.push({
      id: 'unknown_monthly_costs',
      type: 'utilities',
      title: 'Utilities and recurring fees',
      body: `${costInsight.cheapestLabel} is currently at least ${money(costInsight.monthlyDifference)} less per month, before unknown costs.`,
      propertyId: costInsight.cheapestPropertyId,
    });
  }
  if (tradeoff) {
    flipDrivers.push({
      id: tradeoff.id,
      type: 'tradeoff',
      title: 'Monthly cost or commute?',
      body: `${tradeoff.cheaperLabel} saves ${money(tradeoff.monthlyDifference)}/mo; ${tradeoff.commuteLabel} saves about ${Math.round(tradeoff.commuteDifference)} min each way.`,
      tradeoff,
    });
  }

  const insights = {
    properties,
    ranking,
    matchups,
    costInsight,
    tradeoff,
    flipDrivers: flipDrivers.slice(0, 2),
    evidence: [
      { id: 'overall:ranking', type: 'ranking', value: ranking },
      ...matchups.map((row) => ({
        id: row.evidenceId,
        type: 'matchup',
        label: row.label,
        winner: winnerLabel(row, propertyById, indexById),
        values: row.valuesByPropertyId,
        delta: row.delta,
        weight: row.weight,
      })),
    ],
  };
  return {
    ...insights,
    takeFacts: insights.evidence,
    deterministicTake: buildDeterministicTake(insights),
  };
}

export function resultsVersion(scoresByPropertyId = {}) {
  const timestamps = Object.values(scoresByPropertyId)
    .map((score) => score?.computed_at)
    .filter(Boolean)
    .sort();
  return timestamps.at(-1) ?? 'unversioned';
}
