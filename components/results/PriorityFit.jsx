'use client';

import { useEffect, useRef, useState } from 'react';
import IconBadge from '@/components/IconBadge';
import { PROPERTY_COLOR } from '@/lib/chartColors';

function letter(properties, id) {
  return String.fromCharCode(65 + Math.max(0, properties.findIndex((property) => property.id === id)));
}

function winnerText(row, properties) {
  if (row.status === 'tie') return 'About even';
  if (row.status === 'unknown') return 'Not scored yet';
  const winners = row.winnerIds.map((id) => letter(properties, id));
  return winners.length > 1 ? `${winners.join(' & ')} share this one` : `${winners[0]} wins`;
}

function winnerStyle(row, properties) {
  if (!['winner', 'shared'].includes(row.status)) return undefined;
  const colors = row.winnerIds.map((id) => PROPERTY_COLOR[Math.max(0, properties.findIndex((property) => property.id === id)) % PROPERTY_COLOR.length]);
  if (colors.length === 1) return { backgroundColor: colors[0], color: '#fff' };
  return { background: `linear-gradient(90deg, ${colors.map((color, index) => `${color} ${(index / colors.length) * 100}%, ${color} ${((index + 1) / colors.length) * 100}%`).join(', ')})`, color: '#fff' };
}

export default function PriorityFit({ properties, insights, animate = false, onRevealComplete }) {
  const sectionRef = useRef(null);
  const [inView, setInView] = useState(!animate);

  useEffect(() => {
    if (!animate) return undefined;
    const element = sectionRef.current;
    if (!element) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setInView(true);
        observer.disconnect();
      }
    }, { threshold: 0.2 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [animate]);

  if (properties.length < 2 || !insights) return null;
  const rows = [...(insights.biggestScoreDrivers ?? []), ...(insights.otherScoredPriorities ?? [])];

  return (
    <section ref={sectionRef} id="priority-fit" className="relative mt-4 scroll-mt-10 rounded-2xl border-2 border-ink bg-cream-raised px-5 pb-5 pt-5">
      <IconBadge icon="match" color="iris" size={64} sticker className="absolute -top-5 left-5 -rotate-3" />
      <div className="mb-1 flex min-h-9 items-center pl-[4.5rem]"><h2 className="font-display text-xl font-bold">Where each one wins</h2></div>
      <p className="mb-5 text-sm text-ink/60">A quick read of the priorities that actually affect the final score.</p>

      <div className="divide-y-2 divide-ink/10 border-y-2 border-ink/10">
        {rows.map((row, index) => (
          <div
            key={row.id}
            className={`grid gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center ${animate ? 'results-matchup-reveal' : ''} ${inView ? 'is-visible' : ''}`}
            style={animate ? { animationDelay: `${index * 120}ms` } : undefined}
          >
            <div className="flex items-center gap-3">
              <IconBadge icon={row.icon} color="cream" size={42} />
              <h3 className="font-display text-lg font-bold">{row.label}</h3>
            </div>
            <span className={`justify-self-start rounded-full border-2 border-ink px-3 py-1 text-sm font-bold sm:justify-self-end ${['tie', 'unknown'].includes(row.status) ? 'bg-cream text-ink/55' : ''}`} style={winnerStyle(row, properties)}>
              {winnerText(row, properties)}
            </span>
          </div>
        ))}

        {(insights.majorPenalties ?? []).map((item) => {
          const propertyIndex = properties.findIndex((property) => property.id === item.propertyId);
          return (
            <div key={item.evidenceId} className="grid gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="flex items-center gap-3">
                <IconBadge icon="question" color="cream" size={42} />
                <h3 className="font-display text-lg font-bold">{item.label}</h3>
              </div>
              <span className="justify-self-start rounded-full border-2 border-ink bg-coral px-3 py-1 text-sm font-bold text-white sm:justify-self-end">
                <span style={{ color: PROPERTY_COLOR[propertyIndex % PROPERTY_COLOR.length] }} className="mr-1 rounded bg-white px-1">{item.optionLabel}</span>{item.applied_amount === item.nominal_amount ? item.applied_amount : `${item.nominal_amount} nominal · ${item.applied_amount} applied`} major penalty
              </span>
            </div>
          );
        })}

        <div className="flex items-center justify-between gap-3 py-5" onAnimationEnd={onRevealComplete}>
          <span className="font-display text-lg font-extrabold">Overall</span>
          <span className="font-display text-lg font-extrabold">{insights.isTopTie ? 'Too close to call' : `${insights.ranking[0]?.label} has the edge`}</span>
        </div>
      </div>
      <p className="mt-3 text-xs text-ink/45">Only shared, reliable scoring dimensions appear here. Open facts are listed below under “What could change the answer?”.</p>
    </section>
  );
}
