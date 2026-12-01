'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Blob from '@/components/Blob';
import RaeSays from '@/components/RaeSays';
import IconBadge from '@/components/IconBadge';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import { sampleComparison } from '@/lib/sampleComparison';
import { buildResultsInsights } from '@/lib/resultsInsights';

/* ───────────────────────── helpers ───────────────────────── */

const { properties, scoresByPropertyId: scores, costSummaryByPropertyId: costs, commuteByPropertyId: commutes, profile } = sampleComparison;
const LETTERS = properties.map((_, i) => String.fromCharCode(65 + i));
const money = (n) => `$${Math.round(n).toLocaleString()}`;
const dimKeys = Object.keys(scores.A.dimension_scores);
const dimLabel = (key) => scores.A.dimension_scores[key].label;
const SHORT = {
  monthly_affordability: 'Monthly $', movein_affordability: 'Move-in $', commute: 'Commute', space: 'Space',
  day_to_day: 'Vibe', home_pet_friendly: 'Pets', home_air_conditioning: 'AC',
};

function useInView(threshold = 0.25) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setSeen(true); obs.disconnect(); }
    }, { threshold });
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return [ref, seen];
}

function useCountUp(target, run, delay = 0, duration = 900) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!run) return undefined;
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
  }, [target, run, delay, duration]);
  return value;
}

function Section({ tag, title, why, replaces, children }) {
  return (
    <section className="relative rounded-2xl border-2 border-ink bg-cream-raised px-5 pb-6 pt-5 sm:px-7">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <span className="rounded-full border-2 border-ink bg-zest px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider">{tag}</span>
        <h2 className="font-display text-2xl font-extrabold">{title}</h2>
      </div>
      <p className="mb-1 text-sm text-ink/65">{why}</p>
      <p className="mb-5 text-xs font-semibold text-ink/45">{replaces}</p>
      {children}
    </section>
  );
}

function LetterDot({ index, size = 28 }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full border-2 border-ink text-xs font-bold text-white" style={{ background: PROPERTY_COLOR[index], width: size, height: size }}>{LETTERS[index]}</span>
  );
}

function Crown({ className = '' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={className} fill="none">
      <path d="M5 10.5 11.2 16 16 7l4.8 9L27 10.5l-2.2 13H7.2L5 10.5Z" fill="#F4C84A" stroke="var(--color-ink)" strokeLinejoin="round" strokeWidth="2" />
    </svg>
  );
}

/* ───────────────────────── 1. podium hero ───────────────────────── */

function PodiumColumn({ property, index, rank, run }) {
  const score = scores[property.id].overall_score;
  const shown = useCountUp(score, run, 500 + rank * 160);
  const heights = { 1: 210, 2: 175, 3: 145 };
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center justify-end">
      <div className="mb-2 flex flex-col items-center text-center">
        {rank === 1 && (
          <Crown className={`pv-anim mb-1 h-10 w-10 -rotate-6 duration-700 ${run ? 'translate-y-0 opacity-100' : '-translate-y-6 opacity-0'}`} />
        )}
        <p className="font-display text-base font-extrabold leading-tight sm:text-lg">{property.nickname}</p>
        <p className="text-xs font-semibold text-ink/55">{property.address.split(',')[0]}</p>
      </div>
      <div
        className={`pv-anim relative w-full origin-bottom rounded-t-2xl border-2 border-ink duration-700 ${rank === 1 ? 'shadow-[var(--shadow-sticker)]' : ''}`}
        style={{
          height: heights[rank],
          background: PROPERTY_COLOR[index],
          transform: run ? 'scaleY(1)' : 'scaleY(0)',
          transitionDelay: `${(4 - rank) * 160}ms`,
        }}
      >
        <div className="absolute inset-x-0 top-3 text-center text-white">
          <p className="font-display text-4xl font-extrabold leading-none tabular-nums sm:text-5xl">{shown}</p>
          <p className="text-[11px] font-bold uppercase tracking-wider opacity-85">out of 100</p>
        </div>
        <span className="absolute bottom-3 left-1/2 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full border-2 border-ink bg-cream-raised font-display text-lg font-extrabold">{rank}</span>
      </div>
    </div>
  );
}

function PodiumHero({ ranking, take }) {
  const [ref, seen] = useInView(0.3);
  const order = [ranking[1], ranking[0], ranking[2]].filter(Boolean);
  return (
    <div ref={ref}>
      <div className="mb-6">
        <RaeSays wide><strong>{take.headline}</strong> {take.sentences?.[0]?.text}</RaeSays>
      </div>
      <div className="flex items-end gap-2 border-b-2 border-ink px-1 sm:gap-4">
        {order.map((entry) => {
          const index = properties.findIndex((p) => p.id === entry.propertyId);
          return <PodiumColumn key={entry.propertyId} property={properties[index]} index={index} rank={entry.rank} run={seen} />;
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {properties.map((p, i) => (
          <span key={p.id} className="rounded-full border-2 border-ink bg-cream px-3 py-1 text-xs font-bold">
            <span style={{ color: PROPERTY_COLOR[i] }}>{LETTERS[i]}</span> &middot; {p.shortAdvantage}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ───────────────────────── 2. radar ───────────────────────── */

function Legend({ only, setOnly }) {
  return (
    <div className="flex flex-wrap gap-2">
      {properties.map((p, i) => {
        const active = only === null || only === i;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => setOnly(only === i ? null : i)}
            aria-pressed={only === i}
            className={`flex items-center gap-2 rounded-full border-2 border-ink px-3 py-1 text-sm font-bold transition ${active ? 'bg-cream-raised' : 'bg-cream opacity-45'}`}
          >
            <LetterDot index={i} size={22} />
            {p.nickname}
          </button>
        );
      })}
    </div>
  );
}

function Radar() {
  const [ref, seen] = useInView(0.3);
  const [only, setOnly] = useState(null);
  const [hover, setHover] = useState(null);
  const cx = 190; const cy = 190; const R = 120;
  const n = dimKeys.length;
  const angle = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const point = (i, v) => [cx + Math.cos(angle(i)) * R * (v / 100), cy + Math.sin(angle(i)) * R * (v / 100)];
  const poly = (id) => dimKeys.map((key, i) => point(i, scores[id].dimension_scores[key].score).join(',')).join(' ');
  const rings = [25, 50, 75, 100];

  return (
    <div ref={ref} className="grid items-center gap-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <svg viewBox="-45 0 470 380" className="mx-auto w-full max-w-[520px]" role="img" aria-label="Radar chart comparing every priority across the three listings">
        {rings.map((r) => (
          <polygon key={r} points={dimKeys.map((_, i) => point(i, r).join(',')).join(' ')} fill={r === 100 ? 'var(--color-cream)' : 'none'} stroke="var(--color-ink)" strokeOpacity={r === 100 ? 1 : 0.18} strokeWidth={r === 100 ? 2 : 1} strokeDasharray={r === 100 ? undefined : '3 4'} />
        ))}
        {dimKeys.map((key, i) => {
          const [x, y] = point(i, 100);
          const [lx, ly] = point(i, 128);
          return (
            <g key={key}>
              <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--color-ink)" strokeOpacity="0.18" />
              <text x={lx} y={ly} textAnchor={Math.abs(lx - cx) < 6 ? 'middle' : lx > cx ? 'start' : 'end'} dominantBaseline="middle" fill="var(--color-ink)" fontSize="11" fontWeight="700">{SHORT[key]}</text>
            </g>
          );
        })}
        {properties.map((p, idx) => {
          const active = only === null || only === idx;
          return (
            <g key={p.id} style={{ opacity: active ? 1 : 0.08, transformOrigin: `${cx}px ${cy}px`, transform: seen ? 'scale(1)' : 'scale(0.05)', transition: `transform 800ms ${idx * 140}ms cubic-bezier(0.22,1,0.36,1), opacity 300ms` }}>
              <polygon points={poly(p.id)} fill={PROPERTY_COLOR[idx]} fillOpacity="0.2" stroke={PROPERTY_COLOR[idx]} strokeWidth="3.5" strokeLinejoin="round" />
              {dimKeys.map((key, i) => {
                const [x, y] = point(i, scores[p.id].dimension_scores[key].score);
                return <circle key={key} cx={x} cy={y} r="5.5" fill={PROPERTY_COLOR[idx]} stroke="var(--color-ink)" strokeWidth="2" onMouseEnter={() => setHover({ idx, key })} onMouseLeave={() => setHover(null)} />;
              })}
            </g>
          );
        })}
      </svg>
      <div className="space-y-4">
        <Legend only={only} setOnly={setOnly} />
        <div className="min-h-[72px] rounded-xl border-2 border-ink bg-cream px-4 py-3 text-sm">
          {hover ? (
            <>
              <p className="font-display text-base font-extrabold" style={{ color: PROPERTY_COLOR[hover.idx] }}>{properties[hover.idx].nickname} &middot; {dimLabel(hover.key)}</p>
              <p className="font-semibold">{scores[properties[hover.idx].id].dimension_scores[hover.key].score}/100 &mdash; {scores[properties[hover.idx].id].dimension_scores[hover.key].display_value}</p>
            </>
          ) : (
            <p className="font-semibold text-ink/65">Hover a dot for the real number. Click a legend chip to isolate one listing. A bigger, rounder shape means a better fit on more of your priorities.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── 3. heatmap ───────────────────────── */

function cellStyle(score) {
  if (score >= 85) return { background: 'var(--color-zest)' };
  if (score >= 70) return { background: 'color-mix(in srgb, var(--color-zest) 45%, white)' };
  if (score >= 50) return { background: 'var(--color-cream)' };
  return { background: 'color-mix(in srgb, var(--color-coral) 35%, white)' };
}

function Heatmap() {
  const [ref, seen] = useInView(0.2);
  return (
    <div ref={ref}>
      <div className="overflow-x-auto px-2 pb-1 pt-4">
        <div className="min-w-[520px]">
          <div className="grid grid-cols-[150px_repeat(3,minmax(0,1fr))] gap-2 pb-2">
            <span />
            {properties.map((p, i) => (
              <div key={p.id} className="flex items-center justify-center gap-2 text-center">
                <LetterDot index={i} size={24} />
                <span className="text-sm font-extrabold">{p.nickname.split(' ')[0]}</span>
              </div>
            ))}
          </div>
          {dimKeys.map((key, row) => {
            const best = Math.max(...properties.map((p) => scores[p.id].dimension_scores[key].score));
            const weight = scores.A.dimension_scores[key].weight;
            return (
              <div key={key} className="grid grid-cols-[150px_repeat(3,minmax(0,1fr))] gap-2 pb-2">
                <div className="flex flex-col justify-center">
                  <span className="text-sm font-extrabold leading-tight">{dimLabel(key)}</span>
                  <span className="mt-0.5 flex gap-0.5" aria-label={`importance ${weight} of 5`}>
                    {[1, 2, 3, 4, 5].map((s) => <span key={s} className={`h-1.5 w-3 rounded-full border border-ink ${s <= weight ? 'bg-ink' : 'bg-transparent'}`} />)}
                  </span>
                </div>
                {properties.map((p, i) => {
                  const d = scores[p.id].dimension_scores[key];
                  const isBest = d.score === best;
                  return (
                    <div
                      key={p.id}
                      className="pv-anim relative rounded-lg border-2 border-ink px-2 py-2 text-center duration-500"
                      style={{ ...cellStyle(d.score), opacity: seen ? 1 : 0, transform: seen ? 'translateY(0)' : 'translateY(10px)', transitionDelay: `${row * 70 + i * 40}ms`, boxShadow: isBest ? 'var(--shadow-sticker-sm)' : undefined }}
                    >
                      {isBest && <Crown className="absolute -right-2 -top-3 h-6 w-6 rotate-6" />}
                      <p className="font-display text-xl font-extrabold leading-none tabular-nums">{d.score}</p>
                      <p className="mt-1 hidden text-[11px] font-semibold leading-tight text-ink/65 sm:block">{d.display_value}</p>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] font-bold text-ink/65">
        <span className="flex items-center gap-1"><i className="h-3 w-5 rounded border border-ink" style={{ background: 'var(--color-zest)' }} /> strong</span>
        <span className="flex items-center gap-1"><i className="h-3 w-5 rounded border border-ink" style={cellStyle(75)} /> good</span>
        <span className="flex items-center gap-1"><i className="h-3 w-5 rounded border border-ink bg-cream" /> okay</span>
        <span className="flex items-center gap-1"><i className="h-3 w-5 rounded border border-ink" style={cellStyle(20)} /> weak</span>
        <span>&middot; dots under each label = how much you care</span>
      </div>
    </div>
  );
}

/* ───────────────────────── 4. priority blocks ───────────────────────── */

function PriorityBlocks() {
  const [ref, seen] = useInView(0.3);
  const [pick, setPick] = useState(2);
  const dims = scores[properties[pick].id].dimension_scores;
  const totalWeight = dimKeys.reduce((sum, key) => sum + dims[key].weight, 0);
  return (
    <div ref={ref}>
      <div className="mb-4 flex flex-wrap gap-2">
        {properties.map((p, i) => (
          <button key={p.id} type="button" onClick={() => setPick(i)} aria-pressed={pick === i} className={`rounded-full border-2 border-ink px-3 py-1 text-sm font-bold ${pick === i ? 'bg-zest' : 'bg-cream-raised'}`}>{p.nickname}</button>
        ))}
      </div>
      <div className="flex items-end gap-1 border-b-2 border-ink" style={{ height: 200 }} role="img" aria-label="Each column is a priority. Column width is how much you care, column fill is how well this listing does.">
        {dimKeys.map((key, i) => {
          const d = dims[key];
          return (
            <div key={key} className="relative h-full rounded-t-lg border-2 border-b-0 border-ink bg-cream" style={{ width: `${(d.weight / totalWeight) * 100}%` }}>
              <div
                className="pv-anim absolute inset-x-0 bottom-0 flex items-start justify-center rounded-t-md duration-700"
                style={{ height: seen ? `${d.score}%` : '0%', background: d.score < 50 ? 'var(--color-coral)' : PROPERTY_COLOR[pick], transitionDelay: `${i * 90}ms` }}
              >
                <span className="mt-1 text-xs font-extrabold tabular-nums text-white">{d.score}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1">
        {dimKeys.map((key) => (
          <p key={key} className="text-center text-[10px] font-bold leading-tight sm:text-[11px]" style={{ width: `${(dims[key].weight / totalWeight) * 100}%` }}>{SHORT[key]}</p>
        ))}
      </div>
      <p className="mt-3 text-sm text-ink/65">Wider column = matters more to you. Taller fill = this listing does better. A <span className="font-bold text-coral">coral</span> column is a weak spot, and a wide coral column is the one to worry about.</p>
    </div>
  );
}

/* ───────────────────────── 5. money charts ───────────────────────── */

const mid = (a, b) => (a + b) / 2;
const monthlyMid = (id) => mid(costs[id].monthlyMin, costs[id].monthlyMax);
const moveInMid = (id) => mid(costs[id].moveInMin, costs[id].moveInMax);

function BudgetGauge() {
  const [ref, seen] = useInView(0.3);
  const budget = profile.monthly_budget;
  const min = 2200; const max = 3600;
  const pct = (v) => ((v - min) / (max - min)) * 100;
  return (
    <div ref={ref} className="space-y-6">
      {properties.map((p, i) => {
        const c = costs[p.id];
        const over = c.monthlyMax > budget;
        return (
          <div key={p.id}>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-extrabold"><LetterDot index={i} size={22} />{p.nickname}</span>
              <span className={`rounded-full border-2 border-ink px-2 py-0.5 text-xs font-bold ${over ? 'bg-coral/25' : 'bg-zest'}`}>{over ? `${money(c.monthlyMax - budget)} over budget` : `${money(budget - c.monthlyMax)} under budget`}</span>
            </div>
            <div className="relative h-8 rounded-full border-2 border-ink bg-cream">
              <div
                className="pv-anim absolute h-8 rounded-full border-2 border-ink duration-1000"
                style={{ top: -2, left: `${pct(c.monthlyMin)}%`, width: seen ? `${Math.max(pct(c.monthlyMax) - pct(c.monthlyMin), 4)}%` : '0%', background: PROPERTY_COLOR[i], transitionDelay: `${i * 140}ms` }}
              />
              <div className="absolute -top-2 h-12 border-l-2 border-dashed border-ink" style={{ left: `${pct(budget)}%` }} />
            </div>
            <p className="mt-3 text-xs font-semibold text-ink/60">{money(c.monthlyMin)}&ndash;{money(c.monthlyMax)}/mo estimated &middot; a longer bar means we&rsquo;re less sure of the number</p>
          </div>
        );
      })}
      <p className="text-xs font-bold text-ink/55">Dashed line = your {money(budget)} budget</p>
    </div>
  );
}

function CumulativeCost() {
  const [ref, seen] = useInView(0.3);
  const [month, setMonth] = useState(12);
  const W = 560; const H = 260; const pad = { l: 56, r: 16, t: 14, b: 32 };
  const series = properties.map((p) => Array.from({ length: 13 }, (_, m) => moveInMid(p.id) + monthlyMid(p.id) * m));
  const maxY = Math.ceil(Math.max(...series.map((s) => s[12])) / 10000) * 10000;
  const x = (m) => pad.l + (m / 12) * (W - pad.l - pad.r);
  const y = (v) => H - pad.b - (v / maxY) * (H - pad.t - pad.b);
  const finals = series.map((s) => s[month]);
  const cheapest = Math.min(...finals);
  return (
    <div ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Cumulative cash out over the first 12 months for each listing">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={W - pad.r} y1={y(maxY * f)} y2={y(maxY * f)} stroke="var(--color-ink)" strokeOpacity="0.15" strokeDasharray="3 4" />
            <text x={pad.l - 8} y={y(maxY * f)} textAnchor="end" dominantBaseline="middle" fill="var(--color-ink)" fillOpacity="0.6" fontSize="10" fontWeight="700">${((maxY * f) / 1000).toFixed((maxY * f) % 1000 ? 1 : 0)}k</text>
          </g>
        ))}
        {[0, 3, 6, 9, 12].map((m) => <text key={m} x={x(m)} y={H - 10} textAnchor="middle" fill="var(--color-ink)" fillOpacity="0.6" fontSize="10" fontWeight="700">{m === 0 ? 'Move-in' : `Mo ${m}`}</text>)}
        {series.map((s, i) => (
          <polyline key={i} points={s.map((v, m) => `${x(m)},${y(v)}`).join(' ')} fill="none" stroke={PROPERTY_COLOR[i]} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={seen ? 0 : 1} className="pv-anim" style={{ transitionDuration: '1400ms', transitionDelay: `${i * 160}ms` }} />
        ))}
        <line x1={x(month)} x2={x(month)} y1={pad.t} y2={H - pad.b} stroke="var(--color-ink)" strokeWidth="2" />
        {series.map((s, i) => <circle key={i} cx={x(month)} cy={y(s[month])} r="6" fill={PROPERTY_COLOR[i]} stroke="var(--color-ink)" strokeWidth="2" />)}
      </svg>
      <input type="range" min="0" max="12" value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="Month" className="rl-budget-range mt-1 w-full" />
      <div className="mt-3 grid grid-cols-3 gap-2">
        {properties.map((p, i) => (
          <div key={p.id} className="rounded-xl border-2 border-ink px-2 py-2 text-center" style={{ background: finals[i] === cheapest ? 'var(--color-zest)' : 'var(--color-cream)' }}>
            <p className="text-xs font-bold" style={{ color: PROPERTY_COLOR[i] }}>{LETTERS[i]} &middot; {p.nickname.split(' ')[0]}</p>
            <p className="font-display text-lg font-extrabold tabular-nums">{money(finals[i])}</p>
            {finals[i] !== cheapest && <p className="text-[11px] font-bold text-ink/60">+{money(finals[i] - cheapest)}</p>}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-ink/55">Total cash out by {month === 0 ? 'move-in day' : `month ${month}`}: move-in costs plus rent and bills (midpoint of each estimate). Drag the slider to watch the gap open up.</p>
    </div>
  );
}

/* ───────────────────────── 6. commute ───────────────────────── */

function CommuteRace() {
  const [ref, seen] = useInView(0.3);
  const all = properties.map((p) => commutes[p.id].duration_minutes);
  const fastestMin = Math.min(...all);
  return (
    <div ref={ref} className="space-y-3">
      {properties.map((p, i) => {
        const mins = commutes[p.id].duration_minutes;
        const fastest = mins === fastestMin;
        return (
          <div key={p.id} className="flex items-center gap-3">
            <LetterDot index={i} size={32} />
            <div className="relative h-9 flex-1 rounded-full border-2 border-ink bg-cream">
              <div className="pv-anim absolute flex h-9 items-center justify-end rounded-full border-2 border-ink pr-3 duration-1000" style={{ top: -2, left: -2, width: seen ? `calc(${(mins / 30) * 100}% + 4px)` : '0%', background: PROPERTY_COLOR[i], transitionDelay: `${i * 140}ms` }}>
                <span className="text-sm font-extrabold tabular-nums text-white">{mins} min</span>
              </div>
            </div>
            <span className={`w-20 shrink-0 text-center text-xs font-bold ${fastest ? 'rounded-full border-2 border-ink bg-zest py-0.5' : 'text-ink/55'}`}>{fastest ? 'Fastest' : `+${mins - fastestMin} min`}</span>
          </div>
        );
      })}
      <p className="text-xs font-semibold text-ink/55">Transit to {profile.commute_destination_address}. Every extra minute each way is about 1.4 hours a month on a 21-day commute.</p>
    </div>
  );
}

/* ───────────────────────── 7. what-if slider ───────────────────────── */

function weightedScore(id, t) {
  const dims = scores[id].dimension_scores;
  let num = 0; let den = 0;
  for (const key of dimKeys) {
    let w = dims[key].weight;
    if (key === 'monthly_affordability') w = 10 * (1 - t);
    if (key === 'commute') w = 10 * t;
    num += dims[key].score * w; den += w;
  }
  return num / den;
}

// Anchored to the official overall score at the default setting (t = 0.5, where
// cost and commute both weigh 5), so the slider only moves things by how much the
// re-weighting changes each listing, never contradicting the headline scores.
function adjustedScore(id, t) {
  return scores[id].overall_score + (weightedScore(id, t) - weightedScore(id, 0.5));
}

function leaderAt(t) {
  return properties.map((p, i) => ({ i, s: adjustedScore(p.id, t) })).sort((a, b) => b.s - a.s)[0].i;
}

function WhatIf() {
  const [t, setT] = useState(0.5);
  const flips = useMemo(() => {
    const out = []; let prev = null;
    for (let s = 0; s <= 100; s += 1) {
      const w = leaderAt(s / 100);
      if (prev !== null && w !== prev) out.push({ at: s, from: prev, to: w });
      prev = w;
    }
    return out;
  }, []);
  const results = properties.map((p, i) => ({ p, i, score: adjustedScore(p.id, t) })).sort((a, b) => b.score - a.score);
  const leader = results[0].i;

  return (
    <div>
      <div className="mb-1 flex justify-between text-sm font-extrabold"><span>Lower monthly cost</span><span>Shorter commute</span></div>
      <input type="range" min="0" max="100" value={Math.round(t * 100)} onChange={(e) => setT(Number(e.target.value) / 100)} aria-label="Cost versus commute importance" className="rl-budget-range w-full" />
      <div className="relative mt-1 h-8">
        {flips.map((f) => (
          <span key={f.at} className="absolute -translate-x-1/2 text-center text-[11px] font-extrabold leading-none" style={{ left: `${f.at}%` }}>
            <span className="block">&#9650;</span>winner flips
          </span>
        ))}
      </div>
      <div className="mt-3 space-y-2">
        {results.map(({ p, i, score }, rank) => (
          <div key={p.id} className="flex items-center gap-3">
            <span className="w-5 text-center font-display text-lg font-extrabold">{rank + 1}</span>
            <LetterDot index={i} size={32} />
            <div className="relative h-8 flex-1 rounded-lg border-2 border-ink bg-cream">
              <div className="pv-anim h-full rounded-[5px]" style={{ width: `${score}%`, background: PROPERTY_COLOR[i], transitionDuration: '300ms' }} />
              <span className="absolute inset-y-0 right-2 flex items-center text-sm font-extrabold tabular-nums">{Math.round(score)}</span>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 rounded-xl border-2 border-ink bg-cream px-4 py-2 text-sm font-semibold">
        <strong>{properties[leader].nickname}</strong> leads at this setting.{' '}
        {flips.length
          ? `The winner changes ${flips.map((f) => `from ${LETTERS[f.from]} to ${LETTERS[f.to]} at about ${f.at}% commute focus`).join(', then ')}.`
          : 'No matter how you trade cost against commute, the winner never changes. That is a solid pick.'}
      </p>
    </div>
  );
}

/* ───────────────────────── 8. chip property cards ───────────────────────── */

function Chip({ kind, children }) {
  const style = { good: 'bg-zest', bad: 'bg-coral/25', ask: 'bg-iris-soft' }[kind];
  const mark = { good: '+', bad: '−', ask: '?' }[kind];
  return (
    <li className={`flex items-center gap-2 rounded-full border-2 border-ink px-3 py-1.5 text-left text-sm font-bold ${style}`}>
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-ink bg-cream-raised text-xs font-extrabold leading-none">{mark}</span>
      {children}
    </li>
  );
}

function ChipCards({ ranking }) {
  const rankOf = Object.fromEntries(ranking.map((r) => [r.propertyId, r.rank]));
  return (
    <div className="grid gap-5 pt-2 md:grid-cols-3">
      {properties.map((p, i) => {
        const s = scores[p.id];
        const c = costs[p.id];
        const best = rankOf[p.id] === 1;
        return (
          <article key={p.id} className={`relative flex flex-col rounded-2xl border-2 border-ink bg-cream-raised p-4 ${best ? 'shadow-[var(--shadow-sticker)] md:-translate-y-1' : ''}`}>
            {best && <span className="absolute -top-3 left-4 rounded-full border-2 border-ink bg-zest px-3 py-0.5 text-xs font-extrabold">Best fit</span>}
            <div className="mb-3 flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <LetterDot index={i} />
                <h3 className="font-display text-lg font-extrabold leading-tight">{p.nickname}</h3>
              </div>
              <p className="font-display text-3xl font-extrabold leading-none tabular-nums">{s.overall_score}</p>
            </div>
            <div className="mb-3 grid grid-cols-3 gap-1.5 text-center">
              {[
                ['Per month', money(mid(c.monthlyMin, c.monthlyMax))],
                ['Commute', `${commutes[p.id].duration_minutes} min`],
                ['Space', `${p.sqft} ft²`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border-2 border-ink bg-cream px-1 py-1.5">
                  <p className="font-display text-base font-extrabold leading-none tabular-nums">{value}</p>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-ink/55">{label}</p>
                </div>
              ))}
            </div>
            <ul className="mt-auto flex flex-col items-start gap-1.5">
              <Chip kind="good">{p.shortAdvantage}</Chip>
              <Chip kind="bad">{p.largestTradeoff}</Chip>
              <Chip kind="ask">{p.largestUnknown}</Chip>
            </ul>
          </article>
        );
      })}
    </div>
  );
}

/* ───────────────────────── page ───────────────────────── */

export default function ResultsPreviewPage() {
  const [replay, setReplay] = useState(0);
  const insights = useMemo(() => buildResultsInsights({
    properties,
    profile,
    scoresByPropertyId: scores,
    costLineItemsByPropertyId: sampleComparison.costLineItemsByPropertyId,
    costSummaryByPropertyId: costs,
    commuteByPropertyId: commutes,
  }), []);

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="4%" left="90%" color="iris" size={360} opacity={0.45} />
      <Blob top="30%" left="2%" color="coral" size={220} shape={2} opacity={0.25} />
      <Blob top="55%" left="94%" color="zest" size={260} shape={1} opacity={0.3} />
      <Blob top="80%" left="4%" color="signal" size={200} shape={3} opacity={0.2} />
      <Blob top="96%" left="80%" color="iris" size={260} shape={0} opacity={0.25} />

      <div key={replay} className="relative mx-auto max-w-5xl space-y-12 px-6 py-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="mb-1 text-sm font-semibold text-ink/60">Design preview &middot; sample data only &middot; not connected to real comparisons</p>
            <h1 className="font-display text-3xl font-extrabold sm:text-5xl">Results, <HandDrawnUnderline variant={1}>visualized</HandDrawnUnderline></h1>
            <p className="mt-3 text-ink/70">Each block below is a candidate for the results page. Scroll to trigger the animations, and play with the radar legend and the sliders.</p>
          </div>
          <button type="button" onClick={() => setReplay((v) => v + 1)} className="rounded-full border-2 border-ink bg-zest px-5 py-2.5 text-sm font-bold shadow-[var(--shadow-sticker)] transition-all hover:translate-x-px hover:translate-y-px hover:shadow-[var(--shadow-sticker-sm)] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none">&#8635; Replay animations</button>
        </header>

        <Section tag="Idea 1" title="The scoreboard podium" why="Answers 'which one won?' in about a second, before anyone reads a sentence. Rae's take sits right above it." replaces="Upgrades: the top of the page, which is cards plus a text-only take.">
          <PodiumHero ranking={insights.ranking} take={insights.deterministicTake} />
        </Section>

        <Section tag="Idea 2" title="Shape of each listing" why="Seven priorities at once. A big, round shape means well-rounded; a spike with a dent means a trade-off." replaces="Replaces: the written 'strongest advantage / trade-off' lines.">
          <Radar />
        </Section>

        <Section tag="Idea 3" title="Head-to-head grid" why="Every score for every priority in one scannable table. The crown marks who wins each row, and the dots show how much you care about it." replaces="Replaces: the 'Where each one wins' list of text rows.">
          <Heatmap />
        </Section>

        <Section tag="Idea 4" title="Where the points come from" why="Wide columns are your top priorities. Fill height is how well the listing does. It shows why a score landed where it did, without a formula." replaces="Helps with: unexplained score numbers (product principle #2).">
          <PriorityBlocks />
        </Section>

        <Section tag="Idea 5" title="Budget fit gauge" why="Shows the monthly range against your budget line, so uncertainty is visible and 'over budget' is obvious." replaces="Replaces: the 'Est. $2,550–$2,700/mo' text on each card.">
          <BudgetGauge />
        </Section>

        <Section tag="New metric" title="Cash out over the first year" why="Move-in cost and monthly cost are usually compared separately. Together they show the true price of each choice, and where a cheap-to-move-in place stops being cheap." replaces="New: nothing like this exists today.">
          <CumulativeCost />
        </Section>

        <Section tag="Idea 6" title="Commute race" why="Minutes are easier to compare as lengths than as numbers." replaces="Replaces: number-only commute rows.">
          <CommuteRace />
        </Section>

        <Section tag="New metric" title="What if my priorities change?" why="Drag between 'save money' and 'short commute'. It shows live whether the winner holds and marks where it flips. It builds trust, and it extends your existing preview-tradeoff buttons." replaces="Upgrades: the 'preview shorter commute / lower cost' buttons into one continuous control.">
          <WhatIf />
        </Section>

        <Section tag="Idea 7" title="Chip-style property cards" why="The same information as today's cards, but as a number row plus three colored chips: good, trade-off, still unknown. No paragraphs." replaces="Replaces: the prose inside PropertyCard.">
          <ChipCards ranking={insights.ranking} />
        </Section>

        <footer className="flex items-center gap-3 pb-6">
          <IconBadge icon="match" color="iris" size={44} />
          <p className="text-sm font-semibold text-ink/65">Tell me which of these to keep, merge or drop, and I&rsquo;ll wire the winners into the real results page.</p>
        </footer>
      </div>
    </main>
  );
}
