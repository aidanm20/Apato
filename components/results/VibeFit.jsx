import IconBadge from '@/components/IconBadge';
import RaeSays from '@/components/RaeSays';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import { haversineMeters } from '@/lib/geo';
import { propertyLabel } from '@/lib/propertyLabel';
import {
  vibeBonusItems,
  vibeFitFromStoredResults,
  vibeMatchItems,
  vibeTradeoffItems,
} from '@/lib/vibeFit';

function categoryKind(key = '') {
  if (/neighborhood_energy/.test(key)) return 'energy';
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
  if (kind === 'energy') return 'Neighborhood energy';
  if (kind === 'park') return 'Parks';
  if (kind === 'food') return 'Eating out';
  if (kind === 'grocery') return 'Groceries';
  if (kind === 'cafe') return 'Cafés';
  return item.label;
}

function advantageHeadline(item, relative) {
  const prefix = relative ? 'Better for' : 'Easy access to';
  const kind = categoryKind(item?.category_key);
  if (kind === 'energy') return relative ? 'A better match for your preferred neighborhood energy' : 'Matches your preferred neighborhood energy';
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
  if (kind === 'energy') return `${optionLabel} better matches the neighborhood energy you want`;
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
  return (
    <span
      className={`${large ? 'w-14 h-14 rounded-2xl border-4 border-white shadow-[0_3px_8px_rgba(21,22,27,0.22)]' : 'w-7 h-7 rounded-full'} flex items-center justify-center shrink-0 bg-cream`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className={large ? 'w-7 h-7' : 'w-4 h-4'} fill="none" stroke="currentColor" strokeWidth={large ? '2' : '1.8'} strokeLinecap="round" strokeLinejoin="round">
        {kind === 'energy' && <><path d="M4 20V10l5-3v13M9 20V5l6 3v12M15 20v-7l5-2v9M2.5 20h19" /><path d="M6.5 13h.1M12 10h.1M18 15h.1" /></>}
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

function categoryNoun(categoryKey) {
  const kind = categoryKind(categoryKey);
  if (kind === 'energy') return 'neighborhood energy';
  if (kind === 'park') return 'parks';
  if (kind === 'food') return 'food options';
  if (kind === 'grocery') return 'grocery options';
  if (kind === 'cafe') return 'cafes';
  if (kind === 'fitness') return 'fitness options';
  if (kind === 'nightlife') return 'nightlife options';
  return 'places';
}

function relativeConclusion(item, vibes, type) {
  if (type === 'Bonus') return `${item.label} nearby`;
  if (categoryKind(item.categoryKey) === 'energy') return item.fitLabel ?? item.detail;
  const comparable = vibes
    .map((vibe) => (vibe.evidence ?? []).find((candidate) => candidate.category_key === item.categoryKey))
    .filter((candidate) => candidate?.score != null);
  if (comparable.length < 2) return advantageHeadline({ category_key: item.categoryKey, label: item.label }, false);

  const counts = comparable.map((candidate) => candidate.within_10_minutes ?? 0);
  const current = item.within10 ?? 0;
  const highest = Math.max(...counts);
  const lowest = Math.min(...counts);
  const noun = categoryNoun(item.categoryKey);
  if (highest === lowest) return `Similar ${noun} nearby`;
  if (current === highest) return `Most ${noun} nearby`;
  if (current === lowest) return `Fewer ${noun} nearby`;
  return `${noun[0].toUpperCase()}${noun.slice(1)} nearby`;
}

function rawPlace(row) {
  if (row?.raw && typeof row.raw === 'object') return row.raw;
  if (typeof row?.raw !== 'string') return {};
  try {
    return JSON.parse(row.raw);
  } catch {
    return {};
  }
}

function googleMapsHref(place) {
  const raw = rawPlace(place);
  const name = place.place_name ?? raw.name ?? 'Place';
  const location = raw.vicinity ? `${name}, ${raw.vicinity}` : name;
  const params = new URLSearchParams({
    api: '1',
    query: location,
    utm_source: 'rentwise',
    utm_campaign: 'place_details_search',
  });
  const placeId = raw.place_id ?? raw.placeId;
  if (placeId) params.set('query_place_id', placeId);
  return `https://www.google.com/maps/search/?${params.toString()}`;
}

function nearbyPlaces(property, amenityRows, item) {
  const rows = (amenityRows ?? [])
    .filter((row) => row.category === item.categoryKey && row.place_name)
    .map((row) => {
      const storedMinutes = Number(row.travel_time);
      const distance = haversineMeters(property.lat, property.lng, row.lat, row.lng);
      const walkMinutes = Number.isFinite(storedMinutes) && storedMinutes > 0
        ? Math.round(storedMinutes)
        : distance == null ? null : Math.max(1, Math.round(distance / 80));
      return { ...row, walkMinutes };
    })
    .sort((left, right) => (left.walkMinutes ?? Number.POSITIVE_INFINITY) - (right.walkMinutes ?? Number.POSITIVE_INFINITY));

  const preferredRadius = (item.within10 ?? 0) > 0 ? 10 : 15;
  const withinRadius = rows.filter((row) => row.walkMinutes == null || row.walkMinutes <= preferredRadius);
  return withinRadius.length ? withinRadius : rows.slice(0, 1);
}

function EvidenceDisclosure({ item, type, property, amenityRows, vibes }) {
  if (categoryKind(item.categoryKey) === 'energy') {
    return (
      <div className="flex items-start gap-2.5 rounded-xl bg-ink/[0.035] px-3 py-2.5">
        <LifestyleGlyph categoryKey={item.categoryKey} />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold text-ink/50">Neighborhood energy</span>
          <span className="block text-sm font-extrabold leading-snug text-ink">{item.fitLabel ?? item.label}</span>
          {item.summary && <span className="mt-1 block text-xs leading-relaxed text-ink/55">{item.summary}</span>}
        </span>
      </div>
    );
  }
  const places = nearbyPlaces(property, amenityRows, item);
  const title = type === 'Bonus' ? `Bonus · ${item.label}` : item.label;
  const conclusion = relativeConclusion(item, vibes, type);

  return (
    <details className="group rounded-xl bg-ink/[0.035] px-3 py-2.5">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 [&::-webkit-details-marker]:hidden">
        <LifestyleGlyph categoryKey={item.categoryKey} />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold text-ink/50">{title}</span>
          <span className="block text-sm font-extrabold leading-snug text-ink">{conclusion}</span>
        </span>
        {places.length > 0 && (
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-ink text-lg font-bold leading-none transition-transform group-open:rotate-45" aria-hidden="true">+</span>
        )}
      </summary>
      {places.length > 0 && (
        <ul className="ml-9 mt-2 space-y-1.5 pb-0.5">
          {places.map((place) => (
            <li key={place.id ?? `${place.place_name}:${place.lat}:${place.lng}`} className="flex items-baseline justify-between gap-3 text-xs">
              <a
                href={googleMapsHref(place)}
                target="_blank"
                rel="noreferrer"
                className="font-bold text-ink underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
                aria-label={`Open ${place.place_name} in Google Maps`}
              >
                {place.place_name} <span aria-hidden="true">↗</span>
              </a>
              {place.walkMinutes != null && <span className="shrink-0 text-ink/50">~{place.walkMinutes} min walk</span>}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

export default function VibeFit({ properties, profile, amenitiesByPropertyId, scoresByPropertyId }) {
  const vibes = properties.map((property, index) => {
    const label = property.label ?? String.fromCharCode(65 + index);
    const storedScore = scoresByPropertyId?.[property.id] ?? {};
    const storedVibe = storedScore.vibe_fit?.version >= 3 ? storedScore.vibe_fit : null;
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
          const optionLetter = String(label).replace(/^Option\s+/i, '') || String.fromCharCode(65 + index);
          const vibe = vibes[index];
          const matches = vibeMatchItems(vibe, 3, meaningfulKeys);
          const bonuses = vibeBonusItems(vibe, 1, meaningfulKeys);
          const tradeoffs = vibeTradeoffItems(vibe, 1, meaningfulKeys);
          const hasEvidence = matches.length || bonuses.length || tradeoffs.length;

          return (
            <article key={property.id} className="w-full rounded-2xl border-2 border-ink bg-cream-raised p-4">
              <div className="mb-3 flex items-center gap-2.5">
                <span
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-ink text-xs font-bold text-white"
                  style={{ backgroundColor: PROPERTY_COLOR[index % PROPERTY_COLOR.length] }}
                  aria-label={`Option ${optionLetter}`}
                >
                  {optionLetter}
                </span>
                <h3 className="min-w-0 font-display text-base font-extrabold leading-tight text-ink">
                  {propertyLabel(property, `Option ${optionLetter}`)}
                </h3>
              </div>

              <div className="space-y-2">
                {matches.map((match) => <EvidenceDisclosure key={match.id} item={match} type="Match" property={property} amenityRows={amenitiesByPropertyId?.[property.id]} vibes={vibes} />)}
                {bonuses.map((bonus) => <EvidenceDisclosure key={bonus.id} item={bonus} type="Bonus" property={property} amenityRows={amenitiesByPropertyId?.[property.id]} vibes={vibes} />)}
                {tradeoffs.map((tradeoff) => <EvidenceDisclosure key={tradeoff.id} item={tradeoff} type="Trade-off" property={property} amenityRows={amenitiesByPropertyId?.[property.id]} vibes={vibes} />)}
              </div>
              {!hasEvidence && <p className="text-sm leading-relaxed text-ink/60 mt-3">Not enough verified nearby-place data yet.</p>}
            </article>
          );
        })}
      </div>

    </section>
  );
}
