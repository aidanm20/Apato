import IconBadge from '@/components/IconBadge';
import RaeSays from '@/components/RaeSays';
import {
  vibeBonusItems,
  vibeFitFromStoredResults,
  vibeMatchItems,
  vibeTradeoffItems,
} from '@/lib/vibeFit';

function dayToDayBadge(verdict) {
  return {
    Strong: 'Strong overall fit',
    Good: 'Good overall fit',
    Mixed: 'Mixed overall fit',
    'Not enough info': 'Still learning',
  }[verdict] ?? verdict;
}

function categoryKind(key = '') {
  if (/park/.test(key)) return 'park';
  if (/restaurant|cuisine/.test(key)) return 'food';
  if (/grocery/.test(key)) return 'grocery';
  if (/cafe/.test(key)) return 'cafe';
  if (/fitness|gym/.test(key)) return 'fitness';
  if (/music|nightlife|activity/.test(key)) return 'nightlife';
  return 'place';
}

function preferenceLabel(item) {
  const kind = categoryKind(item.category_key);
  if (kind === 'park') return 'Parks';
  if (kind === 'food') return 'Eating out';
  if (kind === 'grocery') return 'Groceries';
  if (kind === 'cafe') return 'Cafés';
  return item.label;
}

function advantageHeadline(item, relative) {
  const prefix = relative ? 'Better for' : 'Easy access to';
  const kind = categoryKind(item?.category_key);
  if (kind === 'park') return `${prefix} parks`;
  if (kind === 'food') return relative ? 'Better for food nearby' : 'Easy for eating out';
  if (kind === 'grocery') return `${prefix} groceries nearby`;
  if (kind === 'cafe') return `${prefix} cafés nearby`;
  if (kind === 'fitness') return `${prefix} fitness nearby`;
  return item?.label ? `${prefix} ${item.label.toLowerCase()}` : 'A similar day-to-day fit';
}

function meaningfulCategoryKeys(vibes, propertyCount) {
  const valuesByKey = new Map();
  for (const vibe of vibes) {
    for (const item of vibe.evidence ?? []) {
      if (item.score == null) continue;
      const values = valuesByKey.get(item.category_key) ?? [];
      values.push({ score: item.score, within10: item.within_10_minutes ?? 0 });
      valuesByKey.set(item.category_key, values);
    }
  }
  return new Set([...valuesByKey.entries()]
    .filter(([, values]) => {
      if (propertyCount === 1) return true;
      if (values.length < propertyCount) return false;
      const scores = values.map((item) => item.score);
      const counts = values.map((item) => item.within10);
      return Math.max(...scores) - Math.min(...scores) >= 15 || Math.max(...counts) - Math.min(...counts) >= 1;
    })
    .map(([key]) => key));
}

function relativeAdvantage(vibes, propertyIndex) {
  const candidates = (vibes[propertyIndex]?.evidence ?? [])
    .filter((item) => item.role !== 'bonus' && item.score != null)
    .map((item) => {
      const peers = vibes
        .filter((_, index) => index !== propertyIndex)
        .map((vibe) => (vibe.evidence ?? []).find((candidate) => candidate.category_key === item.category_key))
        .filter((peer) => peer?.score != null);
      if (!peers.length) return { item, margin: 0, countDiff: 0, relative: false };
      const countDiff = (item.within_10_minutes ?? 0) - Math.max(...peers.map((peer) => peer.within_10_minutes ?? 0));
      const scoreDiff = item.score - Math.max(...peers.map((peer) => peer.score));
      return { item, margin: countDiff * 25 + scoreDiff, countDiff, relative: countDiff > 0 || scoreDiff > 0 };
    })
    .sort((left, right) => right.margin - left.margin || (right.item.importance ?? 0) - (left.item.importance ?? 0) || right.item.score - left.item.score);
  return candidates.find((candidate) => candidate.relative) ?? candidates[0] ?? null;
}

function summaryClause(optionLabel, advantage) {
  if (!advantage?.item || !advantage.relative) return null;
  const slight = advantage.countDiff === 1 ? 'slightly ' : '';
  const kind = categoryKind(advantage.item.category_key);
  if (kind === 'park') return `${optionLabel} has ${slight}better park access`;
  if (kind === 'food') return advantage.countDiff > 0
    ? `${optionLabel} gives you more food options nearby`
    : `${optionLabel} makes eating out a little easier`;
  if (kind === 'grocery') return `${optionLabel} has ${slight}better grocery access`;
  if (kind === 'cafe') return `${optionLabel} has ${slight}better café access`;
  return `${optionLabel} is stronger for ${advantage.item.label.toLowerCase()}`;
}

function averagePrimaryScore(vibe) {
  const scores = (vibe.evidence ?? []).filter((item) => item.role !== 'bonus' && item.score != null).map((item) => item.score);
  return scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null;
}

function raeSummary(vibes, advantages) {
  const clauses = advantages.map((advantage, index) => summaryClause(String.fromCharCode(65 + index), advantage)).filter(Boolean);
  if (!clauses.length) return 'These options look very similar day to day based on what I could verify.';
  const averages = vibes.map(averagePrimaryScore).filter((score) => score != null);
  const close = averages.length > 1 && Math.max(...averages) - Math.min(...averages) <= 12;
  const intro = close ? 'These are pretty close. ' : '';
  if (clauses.length === 1) return `${intro}${clauses[0]}; the other day-to-day differences are small.`;
  return `${intro}${clauses.slice(0, -1).join('; ')}; ${clauses.at(-1)}.`;
}

function basedOnItems(vibes, meaningfulKeys) {
  const firstEvidence = vibes[0]?.evidence ?? [];
  const primary = firstEvidence
    .filter((item) => item.role !== 'bonus')
    .sort((left, right) => Number(meaningfulKeys.has(right.category_key)) - Number(meaningfulKeys.has(left.category_key)) || (right.importance ?? 0) - (left.importance ?? 0));
  const labels = [];
  for (const item of primary) {
    const label = preferenceLabel(item);
    if (!labels.includes(label)) labels.push(label);
    if (labels.length === 2) break;
  }
  const bonus = vibes
    .flatMap((vibe) => vibe.evidence ?? [])
    .filter((item) => item.role === 'bonus' && item.score >= 60 && meaningfulKeys.has(item.category_key))
    .sort((left, right) => right.score - left.score)[0];
  if (bonus) labels.push(`${bonus.label} as a bonus`);
  return labels.slice(0, 3);
}

function LifestyleGlyph({ categoryKey, large = false }) {
  const kind = categoryKind(categoryKey);
  const largeTone = {
    park: 'bg-signal',
    food: 'bg-coral',
    grocery: 'bg-zest',
    cafe: 'bg-iris',
    fitness: 'bg-signal',
    nightlife: 'bg-iris',
    place: 'bg-zest',
  }[kind];
  return (
    <span
      className={`${large ? `w-14 h-14 rounded-2xl border-4 border-white shadow-[0_3px_8px_rgba(21,22,27,0.22)] ${largeTone}` : 'w-7 h-7 rounded-full bg-ink/5'} flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className={large ? 'w-7 h-7' : 'w-4 h-4'} fill="none" stroke="currentColor" strokeWidth={large ? '2' : '1.8'} strokeLinecap="round" strokeLinejoin="round">
        {kind === 'park' && <><path d="M12 3 7.5 9h2L6 14h12l-3.5-5h2L12 3Z" /><path d="M12 14v7" /></>}
        {kind === 'food' && <><path d="M7 3v7M4.5 3v4.5A2.5 2.5 0 0 0 7 10v11M9.5 3v4.5A2.5 2.5 0 0 1 7 10" /><path d="M16 3v18M16 3c4 2 4 8 0 10" /></>}
        {kind === 'grocery' && <><path d="M5 8h14l-1 12H6L5 8Z" /><path d="M9 8a3 3 0 0 1 6 0" /></>}
        {kind === 'cafe' && <><path d="M5 8h11v5a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5V8Z" /><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M7 4v2M11 3v3" /></>}
        {kind === 'fitness' && <><path d="M7 9v6M17 9v6M3 11v2M21 11v2M7 12h10" /></>}
        {kind === 'nightlife' && <><path d="M9 4h6l-1 6a3 3 0 0 1-4 0L9 4Z" /><path d="M12 12v6M9 20h6" /></>}
        {kind === 'place' && <><path d="M12 21s6-5.3 6-11a6 6 0 1 0-12 0c0 5.7 6 11 6 11Z" /><circle cx="12" cy="10" r="2" /></>}
      </svg>
    </span>
  );
}

function EvidenceRow({ item }) {
  return (
    <div className="flex gap-2.5 py-2.5 border-b border-ink/10 last:border-b-0">
      <LifestyleGlyph categoryKey={item.categoryKey} />
      <div className="min-w-0">
        <p className="text-xs font-bold text-ink">{item.label}</p>
        <p className="text-xs text-ink/60 mt-0.5">{item.detail}</p>
      </div>
    </div>
  );
}

function SmallCallout({ item, type }) {
  return (
    <div className="flex gap-2.5 border-t border-ink/10 pt-3 mt-2">
      <LifestyleGlyph categoryKey={item.categoryKey} />
      <div className="min-w-0">
        <p className="text-xs text-ink"><span className="font-bold">{type}:</span> {item.label}{type === 'Bonus' ? ' nearby' : ''}</p>
        <p className="text-xs text-ink/55 mt-0.5">{item.detail}</p>
      </div>
    </div>
  );
}

export default function VibeFit({ properties, profile, amenitiesByPropertyId, scoresByPropertyId }) {
  const vibes = properties.map((property, index) => {
    const label = property.label ?? String.fromCharCode(65 + index);
    const storedScore = scoresByPropertyId?.[property.id] ?? {};
    const storedVibe = storedScore.vibe_fit?.version >= 2 ? storedScore.vibe_fit : null;
    return storedVibe ?? vibeFitFromStoredResults({
      property,
      propertyLabel: label,
      profile,
      amenityRows: amenitiesByPropertyId?.[property.id] ?? [],
      dimensionScores: storedScore.dimension_scores ?? storedScore.dims ?? {},
    });
  });
  if (!vibes.some((vibe) => (vibe.evidence ?? []).length > 0)) return null;

  const meaningfulKeys = meaningfulCategoryKeys(vibes, properties.length);
  const advantages = vibes.map((_, index) => relativeAdvantage(vibes, index));
  const basedOn = basedOnItems(vibes, meaningfulKeys);

  return (
    <section className="relative mt-4 bg-cream-raised border-2 border-ink rounded-2xl px-5 pb-5 pt-5">
      <IconBadge icon="heart" color="coral" size={58} sticker className="absolute -top-4 left-5 rotate-3" />
      <div className="flex items-center min-h-8 pl-16 mb-1">
        <h2 className="font-display font-bold text-xl">Day-to-day fit</h2>
      </div>
      {basedOn.length > 0 && <p className="text-sm text-ink/55 mb-4">Based on: {basedOn.join(' · ')}</p>}

      <RaeSays expression="thinking" wide className="mb-5">{raeSummary(vibes, advantages)}</RaeSays>

      <div className={`grid grid-cols-1 ${properties.length >= 3 ? 'lg:grid-cols-3' : properties.length === 2 ? 'md:grid-cols-2' : ''} items-start gap-4`}>
        {properties.map((property, index) => {
          const label = property.label ?? String.fromCharCode(65 + index);
          const optionLabel = String(label).startsWith('Option ') ? label : `Option ${label}`;
          const vibe = vibes[index];
          const advantage = advantages[index];
          const matches = vibeMatchItems(vibe, 3, meaningfulKeys);
          const bonuses = vibeBonusItems(vibe, 1, meaningfulKeys);
          const tradeoffs = vibeTradeoffItems(vibe, 1, meaningfulKeys);
          const hasEvidence = matches.length || bonuses.length || tradeoffs.length;

          return (
            <article key={property.id} className="w-full rounded-2xl border-2 border-ink bg-cream-raised p-4">
              <div className="flex items-start gap-3 mb-2">
                <LifestyleGlyph categoryKey={advantage?.item?.category_key} large />
                <div className="min-w-0 pt-0.5">
                  <p className="text-xs uppercase tracking-wide font-bold text-ink/45">{optionLabel}</p>
                  <h3 className="font-display font-extrabold text-xl leading-tight mt-0.5">{advantageHeadline(advantage?.item, advantage?.relative)}</h3>
                  <span className="inline-flex rounded-full bg-ink/5 px-2.5 py-1 text-[11px] font-semibold text-ink/55 mt-2">
                    {dayToDayBadge(vibe.verdict)}
                  </span>
                </div>
              </div>

              {matches.length > 0 && <div>{matches.map((match) => <EvidenceRow key={match.id} item={match} />)}</div>}
              {bonuses.map((bonus) => <SmallCallout key={bonus.id} item={bonus} type="Bonus" />)}
              {tradeoffs.map((tradeoff) => <SmallCallout key={tradeoff.id} item={tradeoff} type="Trade-off" />)}
              {!hasEvidence && <p className="text-sm leading-relaxed text-ink/60 mt-3">Not enough verified nearby-place data yet.</p>}
            </article>
          );
        })}
      </div>

      <p className="text-xs text-ink/55 mt-4">Day-to-day fit doesn&rsquo;t affect your main score. Distances are approximate.</p>
    </section>
  );
}
