import { comparableMonthly } from '@/lib/priorityFit';

function rowSummary(row, tradeoff = false) {
  if (!row) return null;
  if (tradeoff) {
    if (row.id === 'monthly_affordability') return 'The trade-off is a higher monthly cost.';
    if (row.id === 'commute') return 'The trade-off is a longer commute.';
    if (row.id === 'movein_affordability') return 'The trade-off is a higher move-in cost.';
    if (row.id === 'space') return 'The trade-off is less space.';
    if (row.id === 'day_to_day') return 'The trade-off is a weaker vibe.';
    return `The trade-off is a weaker fit for ${row.label.toLowerCase()}.`;
  }
  if (row.id === 'monthly_affordability') return 'This option wins on lower monthly costs.';
  if (row.id === 'commute') return 'This option wins on a shorter commute.';
  if (row.id === 'movein_affordability') return 'This option wins on lower move-in costs.';
  if (row.id === 'space') return 'This option gives you more space.';
  if (row.id === 'day_to_day') return 'This option fits your vibe better.';
  return `This option is stronger on ${row.label.toLowerCase()}.`;
}

export function resultCardSummary(insights, propertyId, properties, costSummaries, commutes) {
  const decisive = insights?.matchups?.filter((row) => row.status === 'winner' && row.winnerIds.length === 1) ?? [];
  const strength = decisive
    .filter((row) => row.winnerIds[0] === propertyId)
    .sort((left, right) => Math.abs(right.impactsByPropertyId?.[propertyId] ?? 0) - Math.abs(left.impactsByPropertyId?.[propertyId] ?? 0))[0];
  const relativeTradeoff = decisive
    .filter((row) => row.winnerIds[0] !== propertyId)
    .sort((left, right) => (left.impactsByPropertyId?.[propertyId] ?? 0) - (right.impactsByPropertyId?.[propertyId] ?? 0))[0];
  const uncertainty = insights?.keyUncertainties?.find((item) => item.propertyId === propertyId);
  let tradeoff = relativeTradeoff ? rowSummary(relativeTradeoff, true) : null;
  // Never say an option both wins and loses on the same thing.
  if (!tradeoff && strength?.id !== 'monthly_affordability') {
    const currentMonthly = Number(comparableMonthly(costSummaries?.[propertyId]));
    const monthlyValues = properties.map((property) => Number(comparableMonthly(costSummaries?.[property.id]))).filter(Number.isFinite);
    const cheapest = monthlyValues.length ? Math.min(...monthlyValues) : null;
    if (Number.isFinite(currentMonthly) && cheapest != null && currentMonthly - cheapest > 25) {
      tradeoff = currentMonthly - cheapest <= 100
        ? 'The trade-off is a slightly higher monthly cost.'
        : 'The trade-off is a higher monthly cost.';
    }
  }
  if (!tradeoff && strength?.id !== 'commute') {
    const duration = Number(commutes?.[propertyId]?.duration_minutes ?? commutes?.[propertyId]?.durationMinutes);
    const durations = properties.map((property) => Number(commutes?.[property.id]?.duration_minutes ?? commutes?.[property.id]?.durationMinutes)).filter(Number.isFinite);
    const shortest = durations.length ? Math.min(...durations) : null;
    if (Number.isFinite(duration) && shortest != null && duration - shortest > 3) tradeoff = 'The trade-off is a longer commute.';
  }
  return {
    strength: strength ? rowSummary(strength) : null,
    tradeoff,
    unknown: uncertainty?.label ?? null,
  };
}
