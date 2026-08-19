'use client';

import { useState } from 'react';
import { QuestionRow, AddQuestion } from './QuestionsPanel';
import IconBadge from '@/components/IconBadge';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import { propertyLabel } from '@/lib/propertyLabel';

const QUESTIONS_PAGE_SIZE = 2;

function questionLabel(text) {
  const value = String(text ?? '');
  if (/utilit|heat|hot water|electric|gas/i.test(value)) return 'Utilities';
  if (/broker|realtor fee/i.test(value)) return 'Broker fee';
  if (/dishwasher/i.test(value)) return 'Dishwasher';
  if (/pet|dog|cat/i.test(value)) return 'Pet policy';
  if (/security deposit|upfront|move-in/i.test(value)) return 'Move-in costs';
  if (/application fee/i.test(value)) return 'Application fee';
  if (/lease|renewal/i.test(value)) return 'Lease terms';
  if (/parking/i.test(value)) return 'Parking';
  if (/laundry/i.test(value)) return 'Laundry';
  return 'Worth confirming';
}

function questionPriority(question, profile) {
  const text = String(question.question_text ?? '');
  const mustHaves = [...(profile?.must_haves ?? []), ...(profile?.avoid_conditions ?? [])].join(' ');
  if (/utilit|heat|hot water|electric|gas/i.test(text)) return 100;
  if (profile?.has_pet && /pet|dog|cat/i.test(text)) return 98;
  if (profile?.needs_parking && /parking/i.test(text)) return 97;
  if (/dishwasher/i.test(text) && /dishwasher/i.test(mustHaves)) return 96;
  if (/broker|realtor fee/i.test(text)) return 92;
  if (/security deposit|upfront|move-in/i.test(text)) return 88;
  return 50;
}

function money(value) {
  return `$${Math.round(value ?? 0).toLocaleString('en-US')}`;
}

export default function OpenQuestions({
  comparisonId,
  properties,
  profile,
  questionsByPropertyId,
  insights,
  onQuestionsChanged,
  onEditUtilities,
  onPreviewTradeoff,
  previewing,
  readOnly = false,
}) {
  const isSingle = properties.length === 1;
  const [visibleCountByPropertyId, setVisibleCountByPropertyId] = useState({});

  function showMore(propertyId) {
    setVisibleCountByPropertyId((prev) => ({
      ...prev,
      [propertyId]: (prev[propertyId] ?? QUESTIONS_PAGE_SIZE) + QUESTIONS_PAGE_SIZE,
    }));
  }

  return (
    <section className="relative mt-4 bg-cream-raised border-2 border-ink rounded-2xl px-5 pb-5 pt-5">
      <IconBadge icon="question" color="zest" size={64} sticker className="absolute -top-5 left-5 -rotate-3" />
      <div className="flex items-center min-h-9 pl-[4.5rem] mb-1">
        <h2 className="font-display font-bold text-xl">{isSingle ? 'What could change this evaluation?' : 'What could change the answer?'}</h2>
      </div>
      <p className="text-sm text-ink/60 mb-5">The open facts and trade-offs most likely to change the decision.</p>

      {insights?.flipDrivers?.length > 0 && (
        <div className={`grid gap-4 mb-5 ${insights.flipDrivers.length > 1 ? 'md:grid-cols-2' : ''}`}>
          {insights.flipDrivers.map((driver) => (
            <article key={driver.id} className="rounded-2xl border-2 border-ink bg-cream p-4">
              <h3 className="font-display font-bold text-lg">{driver.title}</h3>
              <p className="mt-1 text-sm text-ink/65">{driver.body}</p>
              {driver.type === 'utilities' && !readOnly && (
                <button type="button" onClick={() => onEditUtilities?.(driver.propertyId)} className="mt-3 text-sm font-bold underline decoration-2 underline-offset-4">
                  Add utility info
                </button>
              )}
              {driver.type === 'tradeoff' && !readOnly && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={previewing} onClick={() => onPreviewTradeoff?.('monthly_rent')} className="rounded-full border-2 border-ink bg-cream-raised px-3 py-2 text-xs font-bold hover:bg-zest disabled:opacity-50">
                    Save {money(driver.tradeoff.monthlyDifference)}/mo with {driver.tradeoff.cheaperLabel}
                  </button>
                  <button type="button" disabled={previewing} onClick={() => onPreviewTradeoff?.('commute')} className="rounded-full border-2 border-ink bg-cream-raised px-3 py-2 text-xs font-bold hover:bg-iris-soft disabled:opacity-50">
                    Save {Math.round(driver.tradeoff.commuteDifference)} min each way with {driver.tradeoff.commuteLabel}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <details className="group rounded-2xl border-2 border-ink/20 bg-cream-raised px-4 py-3 open:pb-4">
        <summary className="cursor-pointer list-none flex items-center justify-between gap-3 font-display font-bold [&::-webkit-details-marker]:hidden">
          Other things worth confirming
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-ink/25 text-sm font-sans text-ink/50 group-open:rotate-45 transition-transform">+</span>
        </summary>
        <div className="mt-3 space-y-4 border-t border-ink/15 pt-4">
          {properties.map((property, index) => {
            const questions = [...(questionsByPropertyId?.[property.id] ?? [])]
              .filter((question) => question.status !== 'answered')
              .sort((left, right) => questionPriority(right, profile) - questionPriority(left, profile));
            const visibleCount = visibleCountByPropertyId[property.id] ?? QUESTIONS_PAGE_SIZE;
            const visibleQuestions = questions.slice(0, visibleCount);
            const remaining = questions.length - visibleQuestions.length;
            return (
              <div key={property.id} className="rounded-xl border-2 border-ink/10 bg-cream px-3.5 py-3">
                <p className="mb-1.5 flex min-w-0 items-center gap-2">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-ink text-[10px] font-bold text-white" style={{ backgroundColor: PROPERTY_COLOR[index % PROPERTY_COLOR.length] }}>
                    {String.fromCharCode(65 + index)}
                  </span>
                  <span className="truncate font-display font-bold text-sm">{propertyLabel(property, `Property ${index + 1}`)}</span>
                </p>
                {questions.length === 0 && <p className="text-sm text-ink/55 pl-8">Nothing important is waiting on an answer.</p>}
                {visibleQuestions.map((question) => readOnly ? (
                  <div key={question.id} className="border-b border-ink/10 py-2.5 last:border-0">
                    <p className="text-xs font-bold text-ink/45">{questionLabel(question.question_text)}</p>
                    <p className="text-sm">{question.question_text}</p>
                  </div>
                ) : (
                  <QuestionRow key={question.id} comparisonId={comparisonId} question={question} title={questionLabel(question.question_text)} onAnswered={onQuestionsChanged} onDeleted={onQuestionsChanged} />
                ))}
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {remaining > 0 && (
                    <button
                      type="button"
                      onClick={() => showMore(property.id)}
                      className="rounded-full border-2 border-ink/25 px-3 py-1.5 text-xs font-bold text-ink/65 hover:border-ink hover:bg-cream-raised hover:text-ink"
                    >
                      Show {Math.min(remaining, QUESTIONS_PAGE_SIZE)} more question{remaining === 1 ? '' : 's'}
                    </button>
                  )}
                  {!readOnly && <AddQuestion comparisonId={comparisonId} propertyId={property.id} onAdded={onQuestionsChanged} />}
                </div>
              </div>
            );
          })}
        </div>
      </details>
    </section>
  );
}
