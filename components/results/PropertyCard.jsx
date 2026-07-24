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
    <div className="border border-gray-300 rounded-xl overflow-hidden bg-white">
      <div className="p-5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="shrink-0 w-6 h-6 rounded-full text-white text-xs font-semibold flex items-center justify-center"
              style={{ backgroundColor: color }}
              aria-hidden="true"
            >
              {optionLetter}
            </span>
            <p className="font-semibold text-gray-900 truncate">{property.address ?? 'Property'}</p>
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
          className="cursor-pointer rounded-lg -m-1 p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
        >
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              {costSummary && (
                <p className="text-sm text-gray-600">
                  Est. ${costSummary.monthlyMin?.toLocaleString()}&ndash;${costSummary.monthlyMax?.toLocaleString()}/mo
                </p>
              )}
              {biggestUnknown && (
                <p className="text-xs text-amber-600 mt-0.5">Biggest unknown: {biggestUnknown.label}</p>
              )}
              {score?.strongest_advantage && (
                <p className="text-sm text-gray-800 font-medium mt-0.5">{score.strongest_advantage}</p>
              )}
            </div>
            {score && (
              <div className="text-right shrink-0">
                <p className="text-3xl font-bold text-gray-900 leading-none">
                  {score.overall_score}
                  <span className="text-sm font-normal text-gray-500">/100</span>
                </p>
                <p className="text-xs text-gray-500 mt-0.5">fit score</p>
              </div>
            )}
          </div>

          <p className="text-xs text-gray-500 underline mt-2">{expanded ? 'Hide details' : 'Show full details'}</p>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-gray-200 p-5 space-y-6">
          <MustHaves property={property} profile={profile} />

          {score && (
            <div>
              <p className="text-sm font-medium text-gray-900 mb-1">How this fit score was calculated</p>
              <p className="text-xs text-gray-500 mb-2">{CONFIDENCE_LABEL[score.confidence] ?? 'Confidence unknown'}</p>
              <div className="space-y-1">
                {Object.entries(score.dimension_scores ?? {}).map(([key, d]) => (
                  <div key={key} className="flex justify-between text-xs">
                    <span className="text-gray-600">{labelForDimension(key, score.dimension_scores)}</span>
                    <span className="font-medium text-gray-900">{Math.round(d.score)} (weight {d.weight})</span>
                  </div>
                ))}
              </div>
              {score.largest_tradeoff && (
                <p className="text-sm text-gray-700 mt-2">Trade-off: {score.largest_tradeoff}</p>
              )}
              {score.largest_unknown && (
                <p className="text-sm text-amber-600 mt-1">Unknown: {score.largest_unknown}</p>
              )}
            </div>
          )}

          <div>
            <p className="text-sm font-medium text-gray-900 mb-2">Before applying, confirm</p>
            {questionList.length === 0 && <p className="text-sm text-gray-500">No open questions.</p>}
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
