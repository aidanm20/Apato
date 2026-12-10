'use client';

import './story.css';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Blob from '@/components/Blob';
import RaeSays from '@/components/RaeSays';
import RLButton from '@/components/RLButton';
import CommuteMap from '@/components/results/CommuteMap';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import { COMMUTE_MODES } from '@/lib/commuteModes';

/*
 * Full-screen, one-idea-per-screen walkthrough of a finished comparison.
 * Everything shown is derived from the same data the full results page uses
 * (insights, scores, cost summaries, commutes, open questions); no numbers are
 * invented here. Screens whose data is missing are skipped.
 */

const money = (n) => `$${Math.round(n).toLocaleString()}`;
const TINTS = ['var(--color-zest)', 'var(--color-iris-soft)', 'var(--color-cream-raised)', 'var(--color-zest)', 'var(--color-iris-soft)'];
const num = (value) => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
const dimsOf = (score) => score?.dimension_scores ?? score?.dims ?? {};

function useCountUp(target, delay = 0, duration = 1000) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const t = setTimeout(() => setValue(target), 0);
      return () => clearTimeout(t);
    }
    let frame; let start;
    const timer = setTimeout(() => {
      const tick = (time) => {
        start ??= time;
        const p = Math.min(1, (time - start) / duration);
        setValue(Math.round(target * (1 - (1 - p) ** 3)));
        if (p < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(frame); };
  }, [target, delay, duration]);
  return value;
}

function Count({ to, delay, prefix = '', suffix = '' }) {
  const v = useCountUp(to, delay);
  return <>{prefix}{v.toLocaleString()}{suffix}</>;
}

function Crown({ className = '', style }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={className} style={style} fill="none">
      <path d="M5 10.5 11.2 16 16 7l4.8 9L27 10.5l-2.2 13H7.2L5 10.5Z" fill="#F4C84A" stroke="var(--color-ink)" strokeLinejoin="round" strokeWidth="2" />
    </svg>
  );
}

function LetterDot({ index, size = 32 }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full border-2 border-ink font-bold text-white" style={{ background: PROPERTY_COLOR[index % PROPERTY_COLOR.length], width: size, height: size, fontSize: size * 0.45 }}>{String.fromCharCode(65 + index)}</span>
  );
}

/* ───────── what-you-told-me chips ───────── */

function profileChips(profile) {
  const chips = [];
  if (num(profile?.monthly_budget)) chips.push(`Under ${money(profile.monthly_budget)}/mo`);
  const priorities = [...(profile?.priorities ?? [])].filter((p) => p?.label && p.dimension !== 'monthly_affordability' && p.dimension !== 'movein_affordability').sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0));
  for (const p of priorities.slice(0, 2)) chips.push(p.label);
  for (const item of (profile?.must_haves ?? []).slice(0, 2)) if (typeof item === 'string') chips.push(item);
  if (profile?.has_pet) {
    const type = profile?.pet_details?.type;
    chips.push(type === 'cat' ? 'Cat-friendly' : type === 'dog' ? 'Dog-friendly' : 'Pet-friendly');
  }
  return [...new Set(chips)].slice(0, 6);
}

/* ───────── scenes ───────── */

function SceneIntro({ ctx }) {
  const chips = profileChips(ctx.profile);
  return (
    <div className="flex flex-col items-center gap-8 text-center">
      <div className="flex flex-wrap justify-center gap-3">
        {ctx.properties.map((p, i) => (
          <div key={p.id} className="st-rise flex max-w-[16rem] items-center gap-2 rounded-full border-2 border-ink bg-cream-raised px-4 py-2" style={{ animationDelay: `${i * 140}ms` }}>
            <LetterDot index={i} size={26} />
            <span className="truncate font-display text-lg font-extrabold">{ctx.name(p, i)}</span>
          </div>
        ))}
      </div>
      {chips.length > 0 && (
        <>
          <p className="st-rise text-sm font-bold uppercase tracking-[0.16em] text-ink/55" style={{ animationDelay: '500ms' }}>measured against what you told me</p>
          <div className="flex max-w-2xl flex-wrap justify-center gap-4">
            {chips.map((text, i) => (
              <span key={text} className="st-stamp rounded-2xl border-2 border-ink px-5 py-3 font-display text-xl font-extrabold shadow-[var(--shadow-sticker)] sm:text-2xl" style={{ background: TINTS[i % TINTS.length], '--rot': `${[-4, 3, -2, 4, -3][i % 5]}deg`, animationDelay: `${700 + i * 260}ms` }}>{text}</span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Confetti({ at }) {
  const colors = ['var(--color-zest)', 'var(--color-iris)', 'var(--color-coral)', 'var(--color-signal)', '#F4C84A'];
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-30">
      {Array.from({ length: 34 }, (_, i) => {
        const a = i * 2.399;
        const r = 150 + (i % 6) * 38;
        return (
          <span key={i} className="st-confetti absolute block border-2 border-ink" style={{ width: 12 + (i % 3) * 5, height: 12 + ((i + 1) % 3) * 5, borderRadius: i % 4 === 0 ? 999 : 3, background: colors[i % colors.length], '--dx': `${Math.cos(a) * r}px`, '--dy': `${Math.sin(a) * r * 0.8 - 40}px`, '--rot': `${(i * 83) % 540}deg`, animationDelay: `${at + 100 + (i % 7) * 40}ms` }} />
        );
      })}
    </div>
  );
}

function DrumCard({ ctx, entry, count, winnerAt }) {
  const property = ctx.properties.find((p) => p.id === entry.propertyId);
  const i = ctx.properties.findIndex((p) => p.id === entry.propertyId);
  const shown = useCountUp(Math.round(entry.score ?? 0), 300 + (count - entry.rank) * 150, 1800);
  const inTie = ctx.isTopTie && ctx.tieGroup.includes(entry.propertyId);
  const isWinner = ctx.isTopTie ? inTie : entry.rank === 1;
  const fadeAt = isWinner ? null : 1500 + (count - entry.rank) * 900;
  return (
    <div className="relative">
      {isWinner && !ctx.isTopTie && <Confetti at={winnerAt} />}
      {isWinner && !ctx.isTopTie && <Crown className="st-crown absolute -top-12 left-1/2 z-20 h-14 w-14 -translate-x-1/2" style={{ animationDelay: `${winnerAt + 200}ms` }} />}
      <div
        className={`st-pop relative w-32 rounded-2xl border-2 border-ink bg-cream-raised p-3 text-center sm:w-52 sm:p-5 ${isWinner ? 'shadow-[var(--shadow-sticker)]' : ''}`}
        style={{ animationDelay: `${i * 160}ms`, '--rot': '0deg', ...(fadeAt ? { animation: `st-pop 650ms ${i * 160}ms cubic-bezier(0.22,1,0.36,1) both, st-out 500ms ${fadeAt}ms ease-out both` } : {}) }}
      >
        <div className={isWinner && !ctx.isTopTie ? 'st-win' : ''} style={isWinner && !ctx.isTopTie ? { animationDelay: `${winnerAt}ms` } : undefined}>
          <div className="mb-3 flex justify-center"><LetterDot index={i} size={36} /></div>
          <p className="line-clamp-2 font-display text-lg font-extrabold leading-tight sm:text-2xl">{ctx.name(property, i)}</p>
          <p className="mt-3 font-display text-5xl font-extrabold leading-none tabular-nums sm:text-7xl" style={{ color: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }}>{shown}</p>
          <p className="text-xs font-bold uppercase tracking-wider text-ink/55">fit score</p>
        </div>
      </div>
    </div>
  );
}

function SceneWinner({ ctx }) {
  const ranking = ctx.ranking;
  const count = ranking.length;
  const winnerAt = 1500 + Math.max(0, count - 2) * 900 + 800;
  const ordered = [...ranking].reverse();
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="relative flex flex-wrap items-end justify-center gap-3 pt-12 sm:gap-6">
        {ordered.map((entry) => <DrumCard key={entry.propertyId} ctx={ctx} entry={entry} count={count} winnerAt={winnerAt} />)}
      </div>
      {ctx.isTopTie && <p className="st-rise rounded-full border-2 border-ink bg-zest px-5 py-2 font-display text-lg font-extrabold" style={{ animationDelay: '2200ms' }}>Within 3 points, so there&rsquo;s no clear winner yet</p>}
    </div>
  );
}

function BigStat({ label, value, sub, delay, tint = 'var(--color-zest)', rot = 0 }) {
  return (
    <div className="st-stamp w-full max-w-[17rem] rounded-3xl border-2 border-ink p-5 text-center shadow-[var(--shadow-sticker)]" style={{ background: tint, '--rot': `${rot}deg`, animationDelay: `${delay}ms` }}>
      <p className="font-display text-5xl font-extrabold leading-none break-words sm:text-6xl">{value}</p>
      <p className="mt-2 font-display text-lg font-extrabold leading-tight">{label}</p>
      <p className="mt-1 text-sm font-semibold text-ink/65">{sub}</p>
    </div>
  );
}

function SceneWhy({ ctx }) {
  const { winnerId, insights, properties } = ctx;
  const others = properties.filter((p) => p.id !== winnerId);
  const wins = (insights.matchups ?? [])
    .filter((row) => row.included && row.status === 'winner' && row.winnerIds.length === 1 && row.winnerIds[0] === winnerId)
    .sort((a, b) => b.maxAbsoluteImpact - a.maxAbsoluteImpact);
  const stats = wins.slice(0, 2).map((row) => ({
    value: row.valuesByPropertyId[winnerId],
    label: row.label,
    sub: `Others: ${others.map((p) => row.valuesByPropertyId[p.id]).join(' · ')}`,
  }));
  if (stats.length < 2 && (ctx.profile?.must_haves ?? []).length > 0 && insights.requirementStatusByPropertyId?.[winnerId] === 'clear') {
    const n = ctx.profile.must_haves.length;
    stats.push({ value: `${n} of ${n}`, label: n === 1 ? 'must-have covered' : 'must-haves covered', sub: 'No conflicts with what you require' });
  }
  const runnerUp = ctx.ranking.find((r) => r.propertyId !== winnerId);
  const lead = Math.round((ctx.ranking[0].score ?? 0) - (runnerUp?.score ?? 0));
  const runnerName = runnerUp ? ctx.name(properties.find((p) => p.id === runnerUp.propertyId), properties.findIndex((p) => p.id === runnerUp.propertyId)) : '';
  const rots = [-3, 2, -2];
  const tints = ['var(--color-zest)', 'var(--color-iris-soft)', 'var(--color-cream-raised)'];
  return (
    <div className="flex flex-wrap items-start justify-center gap-6">
      {stats.map((s, i) => <BigStat key={s.label} {...s} delay={200 + i * 450} tint={tints[i]} rot={rots[i]} />)}
      {runnerUp && <BigStat value={<>+<Count to={lead} delay={900} /></>} label={`points ahead of ${runnerName}`} sub={lead <= 5 ? 'A close call. Try the what-if on the last screen.' : 'A clear lead on what you said matters'} delay={200 + stats.length * 450} tint={tints[stats.length % 3]} rot={rots[stats.length % 3]} />}
    </div>
  );
}

function SceneGiveUp({ ctx }) {
  const { winnerId, properties, insights } = ctx;
  const winnerIndex = properties.findIndex((p) => p.id === winnerId);
  const row = (insights.matchups ?? [])
    .filter((r) => r.included && r.status === 'winner' && r.winnerIds.length === 1 && r.winnerIds[0] !== winnerId)
    .sort((a, b) => (a.impactsByPropertyId?.[winnerId] ?? 0) - (b.impactsByPropertyId?.[winnerId] ?? 0))[0];
  const uncertainty = (insights.keyUncertainties ?? []).find((u) => u.propertyId === winnerId);
  const raw = row ? properties.map((p) => num(row.rawValuesByPropertyId?.[p.id])) : [];
  const asSquares = row?.id === 'space' && raw.every((v) => v != null && v > 0);
  const maxRaw = asSquares ? Math.max(...raw) : 1;
  const bestId = row?.winnerIds[0];
  const bestIndex = properties.findIndex((p) => p.id === bestId);
  return (
    <div className="flex flex-col items-center gap-6">
      {row && (
        <>
          <div className="flex flex-wrap items-end justify-center gap-5 sm:gap-8">
            {properties.map((p, i) => {
              const isW = p.id === winnerId;
              const side = asSquares ? Math.max(70, Math.sqrt(raw[i] / maxRaw) * 190) : 120;
              return (
                <div key={p.id} className="flex flex-col items-center gap-2">
                  <div className={`st-pop grid place-items-center rounded-lg border-2 border-ink p-2 text-center ${isW ? 'shadow-[var(--shadow-sticker)]' : ''}`} style={{ width: side, height: asSquares ? side : 90, background: isW ? 'var(--color-coral)' : 'var(--color-cream-raised)', animationDelay: `${200 + i * 220}ms`, '--rot': '0deg' }}>
                    <span className={`font-display text-xl font-extrabold leading-tight ${isW ? 'text-white' : ''}`}>{asSquares ? `${raw[i].toLocaleString()} sq ft` : row.valuesByPropertyId[p.id]}</span>
                  </div>
                  <span className="flex max-w-[9rem] items-center gap-1.5 text-sm font-extrabold"><LetterDot index={i} size={20} /><span className="truncate">{ctx.name(p, i)}</span></span>
                </div>
              );
            })}
          </div>
          <p className="st-rise max-w-md text-center text-base font-semibold" style={{ animationDelay: '1100ms' }}>
            <span className="rounded bg-coral/25 px-1 font-extrabold">{row.label}</span> is where {ctx.name(properties[winnerIndex], winnerIndex)} is weakest: {row.valuesByPropertyId[winnerId]}, against {row.valuesByPropertyId[bestId]} at {ctx.name(properties[bestIndex], bestIndex)}.
          </p>
        </>
      )}
      {!row && !uncertainty && <p className="st-rise text-center font-display text-2xl font-extrabold">No clear weak spot against the others.</p>}
      {uncertainty && (
        <p className="st-rise max-w-md rounded-2xl border-2 border-ink bg-iris-soft px-5 py-3 text-center text-base font-bold" style={{ animationDelay: '1500ms' }}>Still unclear: {uncertainty.label}</p>
      )}
    </div>
  );
}

function SceneCommute({ ctx }) {
  const { properties, commutes, profile } = ctx;
  const mins = properties.map((p) => num(commutes[p.id]?.duration_minutes ?? commutes[p.id]?.durationMinutes));
  const known = mins.filter((m) => m != null);
  const fastest = Math.min(...known);
  const scale = Math.max(...known, 1) * 1.15;
  const mode = COMMUTE_MODES.includes(profile?.commute_mode) ? profile.commute_mode : 'transit';
  const initialRoutes = useMemo(() => Object.fromEntries(Object.entries(commutes).map(([propertyId, c]) => [propertyId, [{
    provider: c.provider === 'google_routes' || c.mode === 'transit_google' ? 'google_routes' : c.provider,
    label: `To ${profile?.commute_destination_address ?? 'your destination'}`,
    durationMinutes: c.duration_minutes ?? c.durationMinutes,
    distanceMeters: c.distance_meters ?? c.distanceMeters,
    lat: profile?.commute_lat, lng: profile?.commute_lng,
  }]])), [commutes, profile]);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div className="space-y-3">
        {properties.map((p, i) => {
          const m = mins[i];
          if (m == null) return null;
          const isFast = m === fastest;
          return (
            <div key={p.id} className="flex items-center gap-3">
              <LetterDot index={i} size={34} />
              <div className="relative h-11 flex-1 rounded-full border-2 border-ink bg-cream-raised">
                <div className="st-grow absolute -inset-[2px] flex items-center justify-end rounded-full border-2 border-ink pr-3" style={{ width: `calc(${(m / scale) * 100}% + 4px)`, minWidth: 90, background: PROPERTY_COLOR[i % PROPERTY_COLOR.length], animationDelay: `${300 + i * 200}ms` }}>
                  <span className="font-display text-lg font-extrabold text-white tabular-nums">{Math.round(m)} min</span>
                </div>
              </div>
              <span className={`w-20 shrink-0 text-center text-xs font-bold ${isFast ? 'rounded-full border-2 border-ink bg-zest py-1' : 'text-ink/55'}`}>{isFast ? 'Fastest' : `+${Math.round(m - fastest)} min`}</span>
            </div>
          );
        })}
      </div>
      <div className="st-rise rounded-3xl border-2 border-ink bg-cream-raised p-3 shadow-[var(--shadow-sticker)]" style={{ animationDelay: '900ms' }}>
        <CommuteMap comparisonId={ctx.comparisonId} properties={properties} profile={profile} mode={mode} destinationType="work" maxNearby={1} initialRoutesByPropertyId={initialRoutes} skipFetch={!ctx.comparisonId} />
      </div>
    </div>
  );
}

function SceneCost({ ctx }) {
  const { winnerId, costs, costLineItems, profile } = ctx;
  const c = costs[winnerId];
  const budget = num(profile?.monthly_budget);
  const monthlyMin = num(c.monthlyMin) ?? 0;
  const monthlyMax = num(c.monthlyMax) ?? monthlyMin;
  const monthly = (monthlyMin + monthlyMax) / 2;
  const moveIn = ((num(c.moveInMin) ?? 0) + (num(c.moveInMax) ?? num(c.moveInMin) ?? 0)) / 2;
  const unconfirmed = (costLineItems?.[winnerId] ?? []).some((item) => item.source === 'needs_confirmation');
  const under = budget != null ? budget - monthlyMax : null;
  const pct = (v) => Math.min(100, (v / ((budget ?? monthlyMax) * 1.25)) * 100);
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-8">
      <div className="flex flex-wrap items-stretch justify-center gap-5">
        {moveIn > 0 && (
          <>
            <div className="st-pop rounded-3xl border-2 border-ink bg-cream-raised px-7 py-5 text-center shadow-[var(--shadow-sticker)]" style={{ animationDelay: '200ms', '--rot': '-2deg' }}>
              <p className="text-xs font-bold uppercase tracking-wider text-ink/55">Day one, bring</p>
              <p className="font-display text-5xl font-extrabold leading-none sm:text-6xl"><Count to={moveIn} delay={400} prefix="$" /></p>
              <p className="mt-1 text-sm font-semibold text-ink/65">estimated move-in cash</p>
            </div>
            <span className="st-rise self-center font-display text-4xl font-extrabold" style={{ animationDelay: '700ms' }}>&rarr;</span>
          </>
        )}
        <div className="st-pop rounded-3xl border-2 border-ink px-7 py-5 text-center shadow-[var(--shadow-sticker)]" style={{ background: 'var(--color-zest)', animationDelay: '900ms', '--rot': '2deg' }}>
          <p className="text-xs font-bold uppercase tracking-wider text-ink/65">Then every month, about</p>
          <p className="font-display text-5xl font-extrabold leading-none sm:text-6xl"><Count to={monthly} delay={1100} prefix="$" />{unconfirmed ? '+' : ''}</p>
          <p className="mt-1 text-sm font-semibold text-ink/65">{unconfirmed ? 'some costs still need confirming' : 'rent plus estimated bills'}</p>
        </div>
      </div>
      {budget != null && (
        <div className="st-rise w-full" style={{ animationDelay: '1500ms' }}>
          <div className="relative h-10 rounded-full border-2 border-ink bg-cream-raised">
            <div className="st-grow absolute -inset-[2px] rounded-full border-2 border-ink bg-zest" style={{ width: `calc(${pct(monthlyMax)}% + 4px)`, animationDelay: '1700ms' }} />
            <div className="absolute -top-2 h-14 border-l-2 border-dashed border-ink" style={{ left: `${pct(budget)}%` }} />
          </div>
          <div className="relative mt-2 flex justify-between text-xs font-bold text-ink/65">
            <span>$0</span>
            <span className="absolute -translate-x-1/2" style={{ left: `${pct(budget)}%` }}>Your budget {money(budget)}</span>
          </div>
          <p className="mt-6 text-center font-display text-2xl font-extrabold">{under >= 0 ? `${money(under)} under budget, even at the high end.` : `${money(-under)} over budget at the high end.`}</p>
        </div>
      )}
    </div>
  );
}

function SceneAsk({ ctx }) {
  const list = (ctx.questions[ctx.winnerId] ?? []).filter((q) => q.status !== 'answered').slice(0, 3);
  const [done, setDone] = useState({});
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      {list.map((q, i) => {
        const checked = Boolean(done[q.id]);
        return (
          <button key={q.id} type="button" onClick={() => setDone((d) => ({ ...d, [q.id]: !d[q.id] }))} aria-pressed={checked} className={`st-rise flex items-center gap-4 rounded-2xl border-2 border-ink p-4 text-left transition-colors ${checked ? 'bg-zest' : 'bg-cream-raised'} shadow-[var(--shadow-sticker)]`} style={{ animationDelay: `${300 + i * 300}ms` }}>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border-2 border-ink bg-cream-raised font-display text-2xl font-extrabold">{checked ? '✓' : ''}</span>
            <span className={`font-display text-xl font-extrabold leading-snug ${checked ? 'line-through decoration-2' : ''}`}>{q.question_text}</span>
          </button>
        );
      })}
      <p className="st-rise text-center text-sm font-semibold text-ink/65" style={{ animationDelay: '1000ms' }}>Tap to check them off as you get answers. Unanswered questions are what could still change the winner.</p>
    </div>
  );
}

function SceneWhatIf({ ctx }) {
  const { properties, scores, weights } = ctx;
  const [mode, setMode] = useState('base');
  const t = { save: 0, base: null, commute: 0.8 }[mode];
  const scale = 4 * ((weights.monthly + weights.commute) / 2);
  const reweighted = (id, tt) => {
    const dims = dimsOf(scores[id]);
    let n = 0; let d = 0;
    for (const key of Object.keys(dims)) {
      const dim = dims[key];
      if (!dim?.included) continue;
      let w = num(dim.weight) ?? 0;
      if (tt != null && key === 'monthly_affordability') w = scale * (1 - tt);
      if (tt != null && key === 'commute') w = scale * tt;
      n += (num(dim.score) ?? 0) * w; d += w;
    }
    return d ? n / d : 0;
  };
  // Anchored to the official overall score, so "As I said" always matches the headline numbers.
  const adjusted = (id) => (num(scores[id]?.overall_score) ?? 0) + (reweighted(id, t) - reweighted(id, null));
  const ranked = properties.map((p, i) => ({ p, i, s: adjusted(p.id) })).sort((a, b) => b.s - a.s);
  const options = [['save', 'Save money'], ['base', 'As I said'], ['commute', 'Short commute']];
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-6">
      <div className="st-rise flex flex-wrap justify-center gap-3" style={{ animationDelay: '200ms' }}>
        {options.map(([value, label]) => (
          <button key={value} type="button" onClick={() => setMode(value)} aria-pressed={mode === value} className={`rounded-full border-2 border-ink px-5 py-2.5 font-display text-lg font-extrabold transition ${mode === value ? 'bg-zest shadow-[var(--shadow-sticker)]' : 'bg-cream-raised hover:bg-cream'}`}>{label}</button>
        ))}
      </div>
      <div className="w-full space-y-3">
        {ranked.map(({ p, i, s }, rank) => (
          <div key={p.id} className="flex items-center gap-3 transition-all duration-500" style={{ transform: rank === 0 ? 'scale(1.04)' : 'scale(1)' }}>
            <span className="w-8 shrink-0 text-center font-display text-2xl font-extrabold">{rank === 0 ? <Crown className="mx-auto h-8 w-8" /> : rank + 1}</span>
            <div className={`relative h-14 flex-1 rounded-2xl border-2 border-ink bg-cream-raised ${rank === 0 ? 'shadow-[var(--shadow-sticker)]' : ''}`}>
              <div className="absolute inset-0 overflow-hidden rounded-[14px]">
                <div className="h-full transition-all duration-500" style={{ width: `${Math.max(0, Math.min(100, s))}%`, background: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }} />
              </div>
              <span className="absolute inset-y-0 left-3 flex max-w-[60%] items-center"><span className="truncate rounded-full bg-cream-raised px-2 py-0.5 font-display text-lg font-extrabold">{ctx.name(p, i)}</span></span>
              <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-cream-raised px-2 font-display text-xl font-extrabold tabular-nums">{Math.round(s)}</span>
            </div>
          </div>
        ))}
      </div>
      <p className="text-center text-sm font-semibold text-ink/65">Same listings, same facts. Only what you care about most changes, and the ranking can change with it.</p>
    </div>
  );
}

/* ───────── shell ───────── */

export default function ResultsStory({
  comparisonId, properties, profile, scoresByPropertyId, costSummaryByPropertyId, costLineItemsByPropertyId,
  commuteByPropertyId, questionsByPropertyId, insights, onClose,
}) {
  const [scene, setScene] = useState(0);

  const ctx = useMemo(() => {
    const ranking = insights?.ranking ?? [];
    const dims = dimsOf(scoresByPropertyId?.[properties[0]?.id]);
    return {
      comparisonId, properties, profile, insights, ranking,
      scores: scoresByPropertyId ?? {}, costs: costSummaryByPropertyId ?? {}, costLineItems: costLineItemsByPropertyId ?? {},
      commutes: commuteByPropertyId ?? {}, questions: questionsByPropertyId ?? {},
      winnerId: ranking[0]?.propertyId, isTopTie: Boolean(insights?.isTopTie), tieGroup: insights?.tieGroup ?? [],
      weights: { monthly: num(dims.monthly_affordability?.weight) ?? 5, commute: num(dims.commute?.weight) ?? 5 },
      name: (p, i) => (p?.nickname ?? '').trim() || String(p?.address ?? '').split(',')[0].trim() || `Option ${String.fromCharCode(65 + i)}`,
    };
  }, [comparisonId, properties, profile, insights, scoresByPropertyId, costSummaryByPropertyId, costLineItemsByPropertyId, commuteByPropertyId, questionsByPropertyId]);

  const scenes = useMemo(() => {
    const winnerIndex = Math.max(0, properties.findIndex((p) => p.id === ctx.winnerId));
    const wName = ctx.name(properties[winnerIndex], winnerIndex);
    const hasCommute = properties.some((p) => num(ctx.commutes[p.id]?.duration_minutes ?? ctx.commutes[p.id]?.durationMinutes) != null) && profile?.commute_lat != null;
    const hasCost = Boolean(ctx.costs[ctx.winnerId]);
    const hasQuestions = (ctx.questions[ctx.winnerId] ?? []).some((q) => q.status !== 'answered');
    const dimsAll = properties.map((p) => dimsOf(ctx.scores[p.id]));
    const hasWhatIf = dimsAll.every((d) => d.monthly_affordability?.included && d.commute?.included);
    const tie = ctx.isTopTie;
    return [
      { key: 'intro', title: <>Here&rsquo;s what <HandDrawnUnderline variant={0}>I checked</HandDrawnUnderline></>, rae: `${properties.length} places, one you. Let me show you how they stacked up.`, body: <SceneIntro ctx={ctx} /> },
      { key: 'winner', title: tie ? <>Too close <HandDrawnUnderline variant={1}>to call</HandDrawnUnderline></> : <>And the <HandDrawnUnderline variant={1}>winner</HandDrawnUnderline> is&hellip;</>, rae: tie ? 'These are neck and neck. The next screens show what separates them.' : 'Drumroll, please.', expr: tie ? 'thinking' : 'celebrate', body: <SceneWinner ctx={ctx} /> },
      { key: 'why', title: <>{tie ? 'Why ' : 'Why '}<HandDrawnUnderline variant={2}>{wName}</HandDrawnUnderline> {tie ? 'leads' : 'won'}</>, rae: 'These are the things that tipped it for you in particular.', body: <SceneWhy ctx={ctx} /> },
      { key: 'giveup', title: <>What you <HandDrawnUnderline variant={0} color="var(--color-coral)">give up</HandDrawnUnderline></>, rae: 'No place is perfect. Here is the honest trade-off.', body: <SceneGiveUp ctx={ctx} /> },
      ...(hasCommute ? [{ key: 'commute', title: <>Your <HandDrawnUnderline variant={1}>commute</HandDrawnUnderline></>, rae: `Door to ${String(profile.commute_destination_address ?? 'your destination').split(',')[0]}, side by side.`, body: <SceneCommute ctx={ctx} /> }] : []),
      ...(hasCost ? [{ key: 'cost', title: <>What it <HandDrawnUnderline variant={1}>really costs</HandDrawnUnderline></>, rae: 'The move-in number is the one that surprises people.', body: <SceneCost ctx={ctx} /> }] : []),
      ...(hasQuestions ? [{ key: 'ask', title: <>Ask these <HandDrawnUnderline variant={2}>before you sign</HandDrawnUnderline></>, rae: 'A quick message to the landlord could save you a headache.', body: <SceneAsk ctx={ctx} /> }] : []),
      ...(hasWhatIf ? [{ key: 'whatif', title: <>Not <HandDrawnUnderline variant={0}>convinced?</HandDrawnUnderline></>, rae: 'Tell me what matters most and I will re-run it.', body: <SceneWhatIf ctx={ctx} /> }] : []),
    ];
  }, [ctx, properties, profile]);

  const last = scenes.length - 1;
  const current = scenes[Math.min(scene, last)];
  const go = useCallback((delta) => setScene((s) => Math.min(last, Math.max(0, s + delta))), [last]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = previous; };
  }, [go, onClose]);

  if (!ctx.winnerId || scenes.length === 0) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Your results, step by step" className="fixed inset-0 z-[100] overflow-y-auto bg-cream">
      <div className="relative min-h-full overflow-hidden">
        <Blob top="6%" left="86%" color="iris" size={380} opacity={0.5} />
        <Blob top="70%" left="3%" color="zest" size={320} shape={1} opacity={0.38} />
        <Blob top="28%" left="2%" color="coral" size={210} shape={2} opacity={0.25} />
        <Blob top="88%" left="82%" color="signal" size={220} shape={3} opacity={0.2} />
        <Blob top="50%" left="92%" color="zest" size={180} shape={0} opacity={0.25} />

        <div className="relative mx-auto flex min-h-screen max-w-4xl flex-col px-6 py-6">
          <div className="mb-2 flex items-center justify-between gap-4">
            <span className="w-32 text-xs font-bold text-ink/55">{scene + 1} of {scenes.length}</span>
            <div className="flex items-center gap-2" aria-label="Story progress">
              {scenes.map((s, i) => (
                <button key={s.key} type="button" onClick={() => setScene(i)} aria-label={`Go to screen ${i + 1}`} aria-current={i === scene ? 'step' : undefined} className="grid min-h-6 min-w-6 place-items-center">
                  {/* The dot stays small; the button around it is a 24px tap target. */}
                  <span aria-hidden="true" className={`block h-3 rounded-full border-2 border-ink transition-all ${i === scene ? 'w-9 bg-signal' : i < scene ? 'w-3 bg-ink' : 'w-3 bg-cream-raised'}`} />
                </button>
              ))}
            </div>
            <button type="button" onClick={onClose} className="w-32 text-right text-sm font-semibold text-ink/65 underline underline-offset-4 hover:text-ink">Skip to full results</button>
          </div>

          <div key={current.key} className="flex flex-1 flex-col items-center justify-center gap-8 py-6">
            <div className="st-rise w-full max-w-2xl"><RaeSays wide expression={current.expr}>{current.rae}</RaeSays></div>
            <h1 className="st-rise text-center font-display text-4xl font-extrabold leading-[1.02] sm:text-6xl" style={{ animationDelay: '120ms' }}>{current.title}</h1>
            <div className="w-full">{current.body}</div>
          </div>

          <div className="flex items-center justify-between gap-3 pb-2">
            <RLButton variant="secondary" onClick={() => go(-1)} disabled={scene === 0}>&larr; Back</RLButton>
            {scene < last ? (
              <RLButton size="lg" onClick={() => go(1)}>{scene === 0 ? 'Show me' : 'Next'} &rarr;</RLButton>
            ) : (
              <div className="flex flex-wrap justify-end gap-3">
                <RLButton variant="secondary" onClick={() => setScene(0)}>&#8635; Replay</RLButton>
                <RLButton size="lg" onClick={onClose}>See the full breakdown</RLButton>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
