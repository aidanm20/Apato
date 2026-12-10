'use client';

import { useEffect, useState } from 'react';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import ListingTitleLink from '@/components/ListingTitleLink';
import { propertyLabel } from '@/lib/propertyLabel';
import { comparableMonthly } from '@/lib/priorityFit';

function shortAddress(address) {
  const parts = String(address ?? 'Property').split(',').map((part) => part.trim()).filter(Boolean);
  return parts.slice(0, 2).join(', ') || 'Property';
}

function durationOf(commute) {
  return commute?.duration_minutes ?? commute?.durationMinutes ?? null;
}

function cleanInternalLabel(value) {
  return String(value ?? '')
    .replace(/\s*\((?:relative strength|relative weakness|strong point|worth weighing)\)\s*/gi, '')
    .trim();
}

function strengthLabel(value, commute) {
  const clean = cleanInternalLabel(value);
  const minutes = durationOf(commute);
  if (/commute|transit|travel/i.test(clean)) return minutes != null ? 'This option keeps your commute relatively short.' : null;
  if (/vibe|day-to-day|lifestyle/i.test(clean)) return 'This option fits your vibe.';
  if (/monthly affordability|lowest.*rent|lower.*cost|advertised rent/i.test(clean)) return 'This option is easier on your monthly budget.';
  if (/move-in affordability|upfront/i.test(clean)) return 'This option needs less cash up front.';
  if (/space|size|sq ft/i.test(clean)) return 'This option gives you more space.';
  if (/pet/i.test(clean)) return 'This option is a better fit for your pet.';
  if (/parking/i.test(clean)) return 'This option works better for your parking needs.';
  if (/laundry/i.test(clean)) return 'This option has the stronger laundry setup.';
  if (/\bac\b|air conditioning/i.test(clean)) return 'This option better matches your air-conditioning preference.';
  return clean ? `This option is strongest on ${clean.toLowerCase()}.` : null;
}

function tradeoffLabel(value) {
  const clean = cleanInternalLabel(value);
  if (/commute|transit|travel/i.test(clean)) return 'The trade-off is a longer commute.';
  if (/monthly affordability|rent|monthly cost/i.test(clean)) return 'The trade-off is a higher monthly cost.';
  if (/move-in affordability|upfront/i.test(clean)) return 'The trade-off is a higher move-in cost.';
  if (/space|size|sq ft/i.test(clean)) return 'The trade-off is less space.';
  if (/pet/i.test(clean)) return 'The trade-off is a weaker pet fit.';
  if (/parking/i.test(clean)) return 'The trade-off is a weaker parking fit.';
  if (/laundry/i.test(clean)) return 'The trade-off is the laundry setup.';
  if (/\bac\b|air conditioning/i.test(clean)) return 'The trade-off is air conditioning.';
  return clean ? `The trade-off is ${clean.toLowerCase()}.` : null;
}

function AnimatedScore({ value, animate, revealKey, delay = 0 }) {
  const finalScore = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
  const [displayScore, setDisplayScore] = useState(animate ? 0 : finalScore);

  useEffect(() => {
    if (!animate) return undefined;
    let frameId;
    let startTime;
    const timerId = window.setTimeout(() => {
      const tick = (time) => {
        startTime ??= time;
        const progress = Math.min(1, (time - startTime) / 900);
        const eased = 1 - ((1 - progress) ** 3);
        setDisplayScore(Math.round(finalScore * eased));
        if (progress < 1) frameId = window.requestAnimationFrame(tick);
      };
      frameId = window.requestAnimationFrame(tick);
    }, delay);

    return () => {
      window.clearTimeout(timerId);
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, [animate, delay, finalScore, revealKey]);

  return (
    <>
      <span aria-hidden="true">{displayScore}</span>
      <span className="sr-only">{finalScore} out of 100</span>
    </>
  );
}

export function CrownBadge({ rank, animate, tied = false, compact = false }) {
  if (!tied && rank !== 1 && rank !== 2) return null;
  const best = rank === 1;
  return (
    <div className={compact ? 'flex shrink-0 items-center' : 'absolute -left-2 -top-7 z-20 flex items-center gap-1.5'}>
      <span
        role="img"
        aria-label={tied ? 'Too close to call' : best ? 'Best fit' : 'Strong alternative'}
        className={`grid ${compact ? 'h-10 w-10 border-2' : 'h-14 w-14 border-4'} -rotate-6 place-items-center rounded-full border-white shadow-[0_4px_10px_rgba(21,22,27,0.24)] ${animate ? 'results-crown-drop' : ''}`}
        style={{ backgroundColor: tied ? '#F8EFCB' : best ? '#F4C84A' : '#D7DBE3' }}
      >
        {tied ? (
          <svg aria-hidden="true" viewBox="0 0 44 32" className="h-8 w-10" fill="none" stroke="var(--color-ink)" strokeWidth="1.8" strokeLinejoin="round">
            <path d="m2 8 4 4 3-7 3 7 4-4-1.5 9h-11L2 8Z" /><path d="M4 20h10" />
            <path d="m28 8 4 4 3-7 3 7 4-4-1.5 9h-11L28 8Z" /><path d="M30 20h10" />
            <path d="M19 13h6M19 17h6" strokeWidth="2.2" />
          </svg>
        ) : (
            <svg aria-hidden="true" viewBox="0 0 32 32" className={compact ? 'h-6 w-6' : 'h-8 w-8'} fill="none">
            <path d="M5 10.5 11.2 16 16 7l4.8 9L27 10.5l-2.2 13H7.2L5 10.5Z" fill="var(--color-ink)" stroke="var(--color-ink)" strokeLinejoin="round" strokeWidth="1.5" />
            <path d="M8 20.5h16" stroke={best ? '#F4C84A' : '#D7DBE3'} strokeLinecap="round" strokeWidth="2" />
          </svg>
        )}
      </span>
    </div>
  );
}

function ListingPhotoGallery({ property }) {
  const images = (property.image_urls ?? []).filter(Boolean);
  const [selected, setSelected] = useState(0);
  if (images.length === 0) return null;
  const listingName = propertyLabel(property, shortAddress(property.address));

  return (
    <div className="mb-4">
      <div className="relative overflow-hidden rounded-xl border-2 border-ink/15 bg-cream">
        {/* eslint-disable-next-line @next/next/no-img-element -- listing photos can come from arbitrary external hosts or local data URLs */}
        <img
          src={images[selected]}
          alt={`${listingName}, photo ${selected + 1} of ${images.length}`}
          className="h-36 w-full object-cover"
        />
        {images.length > 1 && (
          <span className="absolute bottom-2 right-2 rounded-full border border-ink/20 bg-cream-raised/90 px-2 py-0.5 text-[10px] font-bold tabular-nums">
            {selected + 1}/{images.length}
          </span>
        )}
      </div>
      {images.length > 1 && (
        <div className="mt-2 flex snap-x gap-2 overflow-x-auto pb-1" aria-label={`All photos for ${listingName}`}>
          {images.map((url, imageIndex) => (
            <button
              key={`${url.slice(0, 80)}-${imageIndex}`}
              type="button"
              onClick={() => setSelected(imageIndex)}
              aria-label={`Show photo ${imageIndex + 1} of ${images.length}`}
              aria-pressed={selected === imageIndex}
              className={`shrink-0 snap-start overflow-hidden rounded-lg border-2 transition ${selected === imageIndex ? 'border-ink' : 'border-transparent opacity-70 hover:opacity-100'}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- listing photos can come from arbitrary external hosts or local data URLs */}
              <img src={url} alt="" className="h-12 w-16 object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      {property.photo_reliability === 'representative' && (
        <p className="mt-1.5 text-[10px] font-semibold text-ink/50">Representative listing photos; the exact unit may differ.</p>
      )}
    </div>
  );
}

export default function PropertyCard({
  property,
  index,
  costLineItems,
  costSummary,
  score,
  commute,
  isBestFit = false,
  rank = null,
  isTopTie = false,
  animateScore = false,
  revealKey = null,
  scoreDelay = 0,
  onSeeWhy,
  summaryStrength,
  summaryTradeoff,
  summaryUnknown,
  readOnly = false,
}) {
  const color = PROPERTY_COLOR[index % PROPERTY_COLOR.length];
  const optionLetter = String.fromCharCode(65 + index);
  const nickname = String(property.nickname ?? '').trim();
  const address = String(property.address ?? '').trim();
  const unknown = summaryUnknown !== undefined
    ? summaryUnknown
    : score?.largest_unknown ?? (costLineItems ?? []).find((item) => item.source === 'needs_confirmation')?.label;
  const strength = summaryStrength ?? strengthLabel(score?.strongest_advantage, commute);
  const tradeoff = summaryTradeoff ?? tradeoffLabel(score?.largest_tradeoff);
  const conflicts = (score?.score_modifiers ?? []).filter((item) => item.status === 'conflicts');

  return (
    <article className={`relative flex h-full flex-col rounded-2xl border-2 border-ink bg-cream-raised p-5 transition-transform duration-300 ${isBestFit ? 'z-10 shadow-[var(--shadow-sticker)] lg:scale-[1.025]' : ''}`}>
      <CrownBadge rank={rank} tied={isTopTie} animate={animateScore} />
      <ListingPhotoGallery property={property} />

      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex items-start gap-2 min-w-0">
          <span
            className="shrink-0 w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center border-2 border-ink"
            style={{ backgroundColor: color }}
            aria-label={`Option ${optionLetter}`}
          >
            {optionLetter}
          </span>
          <div className="min-w-0">
            <ListingTitleLink property={property}>
              <h2 className={`inline font-display font-extrabold leading-tight text-ink ${nickname ? 'text-xl' : 'text-lg'}`}>
                {nickname || shortAddress(address)}
              </h2>
            </ListingTitleLink>
            {nickname && address && (
              <p className="mt-1 text-xs font-semibold leading-snug text-ink/55">
                {address}
              </p>
            )}
          </div>
        </div>
        {score && (
          <p className="shrink-0 font-display text-3xl font-extrabold leading-none text-ink tabular-nums">
            <AnimatedScore key={`${revealKey}:${animateScore ? 'reveal' : 'static'}`} value={score.overall_score} animate={animateScore} revealKey={revealKey} delay={scoreDelay} />
            <span className="text-sm font-sans font-normal text-ink/55" aria-hidden="true">/100</span>
          </p>
        )}
      </div>

      <dl className="space-y-2 text-sm mb-4">
        <div className="flex gap-2">
          <dd className="font-semibold text-ink">{strength ?? (isBestFit ? 'This option is the strongest overall match.' : 'This option offers a different balance of your priorities.')}</dd>
        </div>
        {tradeoff && (
          <div className="flex gap-2">
            <dd className="font-semibold text-ink">{tradeoff}</dd>
          </div>
        )}
        {unknown && (
          <div className="flex gap-2">
            <dt className="font-bold text-ink/50 shrink-0">Still unclear:</dt>
            <dd className="font-semibold text-coral">{unknown}</dd>
          </div>
        )}
        {conflicts.map((item) => (
          <div key={item.requirement_id} className="flex gap-2 rounded-lg border border-coral/30 bg-coral/10 px-2.5 py-2">
            <dt className="shrink-0 font-extrabold text-coral">{item.applied_amount === item.nominal_amount ? item.applied_amount : `${item.nominal_amount} nominal · ${item.applied_amount} applied`}</dt>
            <dd className="font-semibold text-ink">{item.label}</dd>
          </div>
        ))}
      </dl>

      {costSummary && (
        <p className="text-sm font-semibold text-ink/70 mt-auto mb-3">
          {costSummary.hasCostShare ? 'Est. your share ' : 'Est. '}~${Math.round(comparableMonthly(costSummary) ?? 0).toLocaleString()}/mo
          {Number(costSummary.estimatedUnknownMonthly) > 0 && (
            <span className="block text-xs font-medium text-ink/50">
              incl. ~${Math.round(costSummary.estimatedUnknownMonthly).toLocaleString()} estimated utilities the listing doesn’t mention
            </span>
          )}
        </p>
      )}

      {!readOnly && onSeeWhy && (
        <button
          type="button"
          onClick={onSeeWhy}
          className="self-start text-sm font-bold text-ink underline decoration-2 underline-offset-4 hover:text-signal"
        >
          See why ↓
        </button>
      )}
    </article>
  );
}
