'use client';

import { useEffect, useRef, useState } from 'react';
import IconBadge from '@/components/IconBadge';

function winnerText(row, properties) {
  if (row.status === 'unknown') return 'Not enough info';
  if (row.status === 'tie') return 'About even';
  const labels = row.winnerIds.map((id) => {
    const index = properties.findIndex((property) => property.id === id);
    return String.fromCharCode(65 + Math.max(0, index));
  });
  return row.status === 'shared' ? `${labels.join(' & ')} share this one` : `${labels[0]} wins`;
}

function valueLine(row, properties) {
  const values = properties.map((property, index) => (
    `${String.fromCharCode(65 + index)} ${row.valuesByPropertyId[property.id] ?? 'Unknown'}`
  ));
  let difference = '';
  if (row.delta != null && row.status === 'winner') {
    if (row.id === 'monthly') difference = ` · $${Math.round(row.delta).toLocaleString('en-US')} apart`;
    if (row.id === 'commute') difference = ` · ${Math.round(row.delta)} min apart`;
    if (row.id === 'movein') difference = ` · $${Math.round(row.delta).toLocaleString('en-US')} apart`;
  }
  return `${values.join(' · ')}${difference}`;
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

  if (properties.length < 2 || !insights?.matchups?.length) return null;
  const top = insights.ranking[0];
  const second = insights.ranking[1];
  const overall = !top || top.score == null || second?.score == null || top.score === second.score
    ? 'Too close to call'
    : `${top.label} has ${top.score - second.score <= 3 ? 'a slight edge' : 'the edge'}`;

  return (
    <section ref={sectionRef} id="priority-fit" className="relative mt-4 scroll-mt-10 bg-cream-raised border-2 border-ink rounded-2xl px-5 pb-5 pt-5">
      <IconBadge icon="match" color="iris" size={64} sticker className="absolute -top-5 left-5 -rotate-3" />
      <div className="flex items-center min-h-9 pl-[4.5rem] mb-1">
        <h2 className="font-display font-bold text-xl">Where each one wins</h2>
      </div>
      <p className="text-sm text-ink/60 mb-5">The clearest differences, using the priorities and facts in this comparison.</p>

      <div className="divide-y-2 divide-ink/10 border-y-2 border-ink/10">
        {insights.matchups.map((row, index) => (
          <div
            key={row.id}
            className={`grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center py-4 ${animate ? 'results-matchup-reveal' : ''} ${inView ? 'is-visible' : ''}`}
            style={animate ? { animationDelay: `${index * 160}ms` } : undefined}
          >
            <div className="flex items-center gap-3 min-w-0">
              <IconBadge icon={row.icon} color={row.id === 'monthly' ? 'zest' : row.id === 'commute' ? 'iris' : 'coral'} size={42} />
              <div className="min-w-0">
                <h3 className="font-display font-bold text-lg leading-tight">{row.label}</h3>
                <p className="text-sm text-ink/55 truncate sm:whitespace-normal">{valueLine(row, properties)}</p>
              </div>
            </div>
            <span className={`justify-self-start sm:justify-self-end rounded-full border-2 border-ink px-3 py-1 text-sm font-bold ${row.status === 'unknown' ? 'bg-cream text-ink/55' : 'bg-zest'} ${animate && inView && row.status !== 'unknown' ? 'results-winner-pop' : ''}`}>
              {winnerText(row, properties)}
            </span>
          </div>
        ))}
        <div
          className={`flex items-center justify-between gap-3 py-5 ${animate ? 'results-matchup-reveal' : ''} ${inView ? 'is-visible' : ''}`}
          style={animate ? { animationDelay: `${insights.matchups.length * 160}ms` } : undefined}
          onAnimationEnd={onRevealComplete}
        >
          <span className="font-display font-extrabold text-lg">Overall</span>
          <span className="font-display font-extrabold text-lg">{overall}</span>
        </div>
      </div>
      <p className="mt-3 text-xs text-ink/45">Scores reflect your priorities, not the overall quality of the listing.</p>
    </section>
  );
}
