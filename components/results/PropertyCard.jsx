'use client';

import { useState } from 'react';
import MustHaves from './MustHaves';
import DecisionStatus from './DecisionStatus';
import { QuestionRow, AddQuestion } from './QuestionsPanel';
import { labelForDimension } from '@/lib/priorityFit';
import { PROPERTY_COLOR } from '@/lib/chartColors';

const CONFIDENCE_LABEL = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence' };

// One property's whole story: a scannable summary (cost, fit score, top
// advantage, decision status) that expands in place into the detail that's
// genuinely per-property (must-haves, scoring breakdown, questions). Cost
// and lifestyle comparisons live in page-level charts instead — the whole
// point of a comparison chart is seeing all properties at once, which a
// collapsed-by-default card can't offer.
export default function PropertyCard({
  comparisonId,
  property,
  index,
  profile,
  costLineItems,
  costSummary,
  score,
  questions,
  decisionStatus,
  isBestFit = false,
  onDecisionChanged,
  onQuestionsChanged,
}) {
  const [expanded, setExpanded] = useState(false);
  const color = PROPERTY_COLOR[index % PROPERTY_COLOR.length];
  const optionLetter = String.fromCharCode(65 + index);
  const biggestUnknown = (costLineItems ?? []).find((i) => i.source === 'needs_confirmation');
  const questionList = (questions ?? []).slice(0, 8);

  function toggleExpanded() {
    setExpanded((v) => !v);
  }

  return (
    <div className={`relative border-2 border-ink rounded-2xl bg-cream-raised ${isBestFit ? 'shadow-[var(--shadow-sticker)]' : ''}`}>
      {isBestFit && (
        <span className="absolute -top-3 left-4 text-[11px] font-bold uppercase tracking-wide bg-zest border-2 border-ink rounded-full px-2.5 py-0.5">
          Best fit
        </span>
      )}
      <div className="p-5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="shrink-0 w-6 h-6 rounded-full text-white text-xs font-bold flex items-center justify-center border-2 border-ink"
              style={{ backgroundColor: color }}
              aria-hidden="true"
            >
              {optionLetter}
            </span>
            <p className="font-display font-bold text-ink truncate">{property.address ?? 'Property'}</p>
          </div>
          <DecisionStatus
            comparisonId={comparisonId}
            property={property}
            status={decisionStatus}
            onChanged={onDecisionChanged}
          />
        </div>

        <div
          role="button"
          tabIndex={0}
          aria-expanded={expanded}
          onClick={toggleExpanded}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggleExpanded();
            }
          }}
          className="cursor-pointer rounded-lg -m-1 p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-signal"
        >
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              {costSummary && (
                <p className="text-sm text-ink/70">
                  Est. ${costSummary.monthlyMin?.toLocaleString()}&ndash;${costSummary.monthlyMax?.toLocaleString()}/mo
                </p>
              )}
              {biggestUnknown && (
                <p className="text-xs text-coral mt-0.5">Biggest unknown: {biggestUnknown.label}</p>
              )}
              {score?.strongest_advantage && (
                <p className="text-sm text-ink font-medium mt-0.5">{score.strongest_advantage}</p>
              )}
            </div>
            {score && (
              <div className="text-right shrink-0">
                <p className="font-display font-extrabold text-3xl text-ink leading-none">
                  {score.overall_score}
                  <span className="text-sm font-sans font-normal text-ink/60">/100</span>
                </p>
                <p className="text-xs text-ink/60 mt-0.5">fit score</p>
              </div>
            )}
          </div>

          <p className="text-xs font-semibold text-ink/60 underline mt-2">{expanded ? 'Hide details' : 'Show full details'}</p>
        </div>
      </div>

      {expanded && (
        <div className="border-t-2 border-ink/15 p-5 space-y-6">
          {property.image_urls?.length > 0 ? (
            <div className="flex gap-2 overflow-x-auto -mx-1 px-1">
              {property.image_urls.slice(0, 6).map((url, i) => (
                // eslint-disable-next-line @next/next/no-img-element -- arbitrary external listing photos, no fixed domain to allowlist
                <img
                  key={i}
                  src={url}
                  alt={`${property.address ?? 'Property'} photo ${i + 1}`}
                  className="h-24 w-32 object-cover rounded-xl border-2 border-ink shrink-0 bg-cream"
                />
              ))}
            </div>
          ) : (
            <div className="h-20 rounded-xl border-2 border-dashed border-ink/40 flex items-center justify-center text-xs text-ink/50">
              No photos yet
            </div>
          )}

          <MustHaves property={property} profile={profile} />

          {score && (
            <div>
              <p className="font-display font-bold text-ink mb-1">How this fit score was calculated</p>
              <p className="text-xs text-ink/60 mb-2">{CONFIDENCE_LABEL[score.confidence] ?? 'Confidence unknown'}</p>
              <div className="space-y-1">
                {Object.entries(score.dimension_scores ?? {}).map(([key, d]) => (
                  <div key={key} className="flex justify-between text-xs">
                    <span className="text-ink/70">{labelForDimension(key, score.dimension_scores)}</span>
                    <span className="font-bold text-ink">{Math.round(d.score)} (weight {d.weight})</span>
                  </div>
                ))}
              </div>
              {score.largest_tradeoff && (
                <p className="text-sm text-ink/80 mt-2">Trade-off: {score.largest_tradeoff}</p>
              )}
              {score.largest_unknown && (
                <p className="text-sm text-coral font-semibold mt-1">Unknown: {score.largest_unknown}</p>
              )}
            </div>
          )}

          <div>
            <p className="font-display font-bold text-ink mb-2">Before applying, confirm</p>
            {questionList.length === 0 && <p className="text-sm text-ink/60">No open questions.</p>}
            {questionList.map((q) => (
              <QuestionRow
                key={q.id}
                comparisonId={comparisonId}
                question={q}
                onAnswered={onQuestionsChanged}
              />
            ))}
            <AddQuestion comparisonId={comparisonId} propertyId={property.id} onAdded={onQuestionsChanged} />
          </div>
        </div>
      )}
    </div>
  );
}
